-- Public financing application intake. The full personal/financial payload stays in
-- the non-exposed client_private schema and is only returned to an authenticated
-- staff member through a server-only RPC. Apply to the CLIENT Supabase project.
begin;

create table client_private.public_applications (
  id uuid primary key,
  payload jsonb not null,
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'new' check (status in ('new','closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  delete_after timestamptz,
  check ((status='new' and closed_at is null and delete_after is null) or
         (status='closed' and closed_at is not null and delete_after=closed_at+interval '30 days'))
);
alter table client_private.public_applications alter column email_hash drop not null;
create index public_applications_inbox on client_private.public_applications(created_at desc) where status='new';
create index public_applications_expiry on client_private.public_applications(delete_after) where status='closed';
alter table client_private.public_applications enable row level security;
revoke all on client_private.public_applications from public, anon, authenticated, service_role;

create table client_private.public_application_rate_limits (
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  submitted_at timestamptz not null default now()
);
create index public_application_rate_limits_recent on client_private.public_application_rate_limits(email_hash,submitted_at desc);
alter table client_private.public_application_rate_limits enable row level security;
revoke all on client_private.public_application_rate_limits from public, anon, authenticated, service_role;

create or replace function public.client_application_submit(p_id uuid,p_payload jsonb,p_email_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare prior client_private.public_applications;begin
 if p_id is null or p_payload is null or jsonb_typeof(p_payload) is distinct from 'object'
    or octet_length(p_payload::text)>20000 or p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$'
    or lower(btrim(p_payload->>'email')) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
 then raise exception 'application_invalid';end if;
 select * into prior from client_private.public_applications where id=p_id;
 if found then
   if prior.payload<>p_payload or (prior.status='new' and prior.email_hash is distinct from p_email_hash) then raise exception 'application_idempotency_conflict';end if;
   return jsonb_build_object('id',prior.id,'status',prior.status);
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_email_hash,0));
 if (select count(*) from client_private.public_application_rate_limits where email_hash=p_email_hash and submitted_at>now()-interval '1 hour')>=3
 then raise exception 'application_rate_limited';end if;
 insert into client_private.public_application_rate_limits(email_hash) values(p_email_hash);
 insert into client_private.public_applications(id,payload,email_hash) values(p_id,p_payload,p_email_hash);
 return jsonb_build_object('id',p_id,'status','new');
end $$;

create or replace function public.client_application_admin_list(p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare staff_role text:=client_private.require_staff(p_actor);result jsonb;begin
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'payload',payload,'status',status,'created_at',created_at,
   'closed_at',closed_at,'delete_after',delete_after) order by created_at desc),'[]'::jsonb)
 into result from (select * from client_private.public_applications order by created_at desc limit 500) a;
 insert into client_private.admin_audit(admin_subject,action,reason)
 values(p_actor,'public_application_list','Consultation de la boîte des demandes publiques');
 return jsonb_build_object('role',staff_role,'applications',result);
end $$;

create or replace function public.client_application_admin_close(p_actor uuid,p_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare staff_role text:=client_private.require_staff(p_actor,true);a record;begin
 if p_id is null or length(coalesce(btrim(p_reason),'')) not between 3 and 300 then raise exception 'application_invalid';end if;
 select * into a from client_private.public_applications where id=p_id for update;
 if not found then raise exception 'application_not_found';end if;
 if a.status='closed' then return jsonb_build_object('id',a.id,'status',a.status,'closed_at',a.closed_at,'delete_after',a.delete_after);end if;
 update client_private.public_applications set status='closed',closed_at=now(),delete_after=now()+interval '30 days',email_hash=null where id=p_id returning * into a;
 insert into client_private.admin_audit(admin_subject,action,entity_id,reason)
 values(p_actor,'public_application_closed',p_id,btrim(p_reason));
 return jsonb_build_object('id',a.id,'status',a.status,'closed_at',a.closed_at,'delete_after',a.delete_after);
end $$;

create or replace function public.client_application_cleanup()
returns integer language plpgsql security definer set search_path='' as $$
declare deleted_count integer;begin
 delete from client_private.public_applications where status='closed' and delete_after<=now();
 get diagnostics deleted_count=row_count;
 delete from client_private.public_application_rate_limits where submitted_at<now()-interval '2 days';
 return deleted_count;
end $$;

revoke all on function public.client_application_submit(uuid,jsonb,text) from public,anon,authenticated;
revoke all on function public.client_application_admin_list(uuid) from public,anon,authenticated;
revoke all on function public.client_application_admin_close(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.client_application_cleanup() from public,anon,authenticated;
grant execute on function public.client_application_submit(uuid,jsonb,text) to service_role;
grant execute on function public.client_application_admin_list(uuid) to service_role;
grant execute on function public.client_application_admin_close(uuid,uuid,text) to service_role;
grant execute on function public.client_application_cleanup() to service_role;

-- Supabase offers pg_cron in this project. Run the expiry sweep frequently so
-- deletion occurs no later than five minutes after the 30-day retention date.
create extension if not exists pg_cron with schema pg_catalog;
do $$ declare old_job bigint;begin
 for old_job in select jobid from cron.job where jobname='client-public-application-cleanup' loop
   perform cron.unschedule(old_job);
 end loop;
 perform cron.schedule('client-public-application-cleanup','*/5 * * * *',
   'select public.client_application_cleanup()');
end $$;
commit;

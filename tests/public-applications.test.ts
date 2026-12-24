import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { installationSql } from '../scripts/database/bolt-kit.mjs';

const ACTOR='b0000000-0000-4000-8000-000000000099';
const payload={expertise:'Prêt',amount:'25000',repaymentMonths:'60',currency:'EUR',lastName:'Test',firstName:'Applicant',address:'12 rue Exemple',email:'test@example.test',phone:'+33123456789',country:'France',birthDate:'1990-01-01',birthPlace:'Paris',gender:'Autre',maritalStatus:'Célibataire',identityNumber:'TEST-123',nationality:'Française',employment:'Salarié(e)',income:'1000',otherIncome:'0',expenses:'200',madeIn:'Paris',date:'2026-01-01',iban:'FR7630006000011234567890189',socialSecurity:'TEST-SSN',certified:true,certificationText:'Déclaration',transmissionConsent:true};
function testInstall(){return installationSql('client').replace(/^create extension if not exists pg_cron with schema pg_catalog;$/gm,'');}

test('demandes publiques : privé, staff-only, clôture auditée, échéance +30j et purge planifiée',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}');
   create table auth.mfa_factors(id uuid primary key default gen_random_uuid(),user_id uuid,status text);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$;
   create schema cron;create sequence cron.job_seq;create table cron.job(jobid bigint primary key,jobname text not null);
   create function cron.unschedule(p_jobid bigint) returns boolean language plpgsql as $$begin delete from cron.job where jobid=p_jobid;return found;end$$;
   create function cron.schedule(p_jobname text,p_schedule text,p_command text) returns bigint language plpgsql as $$declare n bigint;begin n:=nextval('cron.job_seq');insert into cron.job values(n,p_jobname);return n;end$$;`);
  await db.exec(testInstall());
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'owner@example.test',now())",[ACTOR]);
  await db.query("insert into client_private.staff(admin_subject,role,active) values($1,'owner',true)",[ACTOR]);
  assert.equal((await db.query<{count:number}>("select count(*)::int count from cron.job where jobname='client-public-application-cleanup'")).rows[0].count,1);
  const id='b0000000-0000-4000-8000-000000000101';const emailHash='a'.repeat(64);
  await db.exec('set role service_role');
  const inserted=(await db.query<{data:{id:string,status:string}}>('select public.client_application_submit($1,$2::jsonb,$3) data',[id,JSON.stringify(payload),emailHash])).rows[0].data;
  assert.deepEqual(inserted,{id,status:'new'});
  assert.deepEqual((await db.query<{data:{id:string,status:string}}>('select public.client_application_submit($1,$2::jsonb,$3) data',[id,JSON.stringify(payload),emailHash])).rows[0].data,inserted);
  await db.exec('reset role');await db.exec('set role authenticated');
  await assert.rejects(db.query('select public.client_application_admin_list($1)',[ACTOR]),/permission denied/);
  await db.exec('reset role');await db.exec('set role anon');
  await assert.rejects(db.query('select public.client_application_submit($1,$2::jsonb,$3)',[id,JSON.stringify(payload),emailHash]),/permission denied/);
  await db.exec('reset role');await db.exec('set role service_role');
  const listed=(await db.query<{data:{role:string;applications:{payload:Record<string,unknown>}[]}}>('select public.client_application_admin_list($1) data',[ACTOR])).rows[0].data;
  assert.equal(listed.role,'owner');assert.equal(listed.applications.length,1);assert.equal(listed.applications[0].payload.socialSecurity,'TEST-SSN');
  const closed=(await db.query<{data:{id:string;status:string;closed_at:string;delete_after:string}}>('select public.client_application_admin_close($1,$2,$3) data',[ACTOR,id,'Demande traitée après contact'])).rows[0].data;
  assert.equal(closed.status,'closed');assert.equal(new Date(closed.delete_after).getTime()-new Date(closed.closed_at).getTime(),30*24*60*60*1000);
  const limitedHash='b'.repeat(64);
  for(let n=1;n<=3;n++)await db.query('select public.client_application_submit($1,$2::jsonb,$3)',[`b0000000-0000-4000-8000-00000000020${n}`,JSON.stringify({...payload,email:`person${n}@example.test`}),limitedHash]);
  await assert.rejects(db.query('select public.client_application_submit($1,$2::jsonb,$3)',['b0000000-0000-4000-8000-000000000204',JSON.stringify(payload),limitedHash]),/application_rate_limited/);
 }finally{await db.close();}
});

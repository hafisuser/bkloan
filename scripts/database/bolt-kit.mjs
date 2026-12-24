import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const targets = {
  client: { directory: 'supabase/client-migrations', schema: 'client_private' },
  admin: { directory: 'supabase/migrations', schema: 'group_private' },
};

export function migrationPlan(target) {
  const config = targets[target];
  if (!config) throw new Error('Target must be client or admin');
  return readdirSync(resolve(root, config.directory)).filter(name => /^\d{12}_.+\.sql$/.test(name)).sort().map(name => {
    const path = `${config.directory}/${name}`;
    const sql = readFileSync(resolve(root, path), 'utf8');
    // Existing migrations each have exactly one outer transaction. Never silently
    // alter new transaction layouts: they require an explicit installer review.
    if ((sql.match(/^begin;\s*$/gmi) || []).length !== 1 || (sql.match(/^commit;\s*$/gmi) || []).length !== 1) {
      throw new Error(`Review transaction boundaries: ${path}`);
    }
    return { name, path, sha256: createHash('sha256').update(sql).digest('hex'), sql };
  });
}

export function preflightSql(target) {
  if (!targets[target]) throw new Error('Target must be client or admin');
  return `-- Compatibility and fresh-install guard. Does not create provider Auth objects.
do $bolt_preflight$
declare required_role text; required_column text;
begin
 if current_setting('server_version_num')::integer < 150000 then
  raise exception 'bolt_requires_postgresql_15_or_newer';
 end if;
 foreach required_role in array array['anon','authenticated','service_role'] loop
  if not exists(select 1 from pg_roles where rolname=required_role) then
   raise exception 'bolt_missing_provider_role: %', required_role;
  end if;
 end loop;
 if to_regclass('auth.users') is null or to_regclass('auth.mfa_factors') is null
    or to_regprocedure('auth.uid()') is null or to_regprocedure('auth.jwt()') is null then
  raise exception 'bolt_missing_auth_or_mfa_contract';
 end if;
 foreach required_column in array array['id','email','email_confirmed_at','raw_user_meta_data'] loop
  if not exists(select 1 from information_schema.columns where table_schema='auth' and table_name='users' and column_name=required_column) then
   raise exception 'bolt_missing_auth_users_column: %', required_column;
  end if;
 end loop;
 foreach required_column in array array['id','user_id','status'] loop
  if not exists(select 1 from information_schema.columns where table_schema='auth' and table_name='mfa_factors' and column_name=required_column) then
   raise exception 'bolt_missing_mfa_column: %', required_column;
  end if;
 end loop;
 if to_regnamespace('client_private') is not null or to_regnamespace('group_private') is not null then
  raise exception 'bolt_fresh_install_only_use_a_distinct_empty_database';
 end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and (p.proname like 'client\\_%' escape '\\' or p.proname like 'group\\_%' escape '\\')) then
  raise exception 'bolt_existing_application_functions_require_manual_review';
 end if;
end $bolt_preflight$;
`;
}

export function verificationSql(target) {
  const config = targets[target];
  if (!config) throw new Error('Target must be client or admin');
  return `-- Catalog checks only: no customer data, keys, emails or financial changes.
do $bolt_verify$
declare item record; principal text;
begin
 if to_regnamespace('${config.schema}') is null then raise exception 'bolt_missing_application_schema';end if;
 for item in select c.oid,c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
             where n.nspname='${config.schema}' and c.relkind in ('r','p') loop
  if not item.relrowsecurity then raise exception 'bolt_rls_missing: %',item.relname;end if;
  foreach principal in array array['anon','authenticated','service_role'] loop
   if has_table_privilege(principal,item.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
    raise exception 'bolt_direct_table_privilege: %.%',principal,item.relname;
   end if;
  end loop;
 end loop;
 for item in select p.oid,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
             where n.nspname='${config.schema}' loop
  foreach principal in array array['anon','authenticated','service_role'] loop
   if has_function_privilege(principal,item.oid,'EXECUTE') then
    raise exception 'bolt_private_function_privilege: %.%',principal,item.proname;
   end if;
  end loop;
 end loop;
 for item in select p.oid,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
             where n.nspname='public' and starts_with(p.proname,'${target === 'client' ? 'client_' : 'group_'}') loop
  if has_function_privilege('anon',item.oid,'EXECUTE') then
   raise exception 'bolt_anonymous_rpc_privilege: %',item.proname;
  end if;
 end loop;
 ${target === 'client' ? `if to_regclass('client_private.reference_registry') is null or to_regclass('client_private.reference_rotations') is null then
  raise exception 'bolt_migration_010_missing';end if;
 if public.client_portal_capabilities()->>'self_card_association' is distinct from 'true' or to_regprocedure('public.client_card_associate(jsonb,uuid)') is null then raise exception 'bolt_migration_011_missing';end if;
 if public.client_portal_capabilities()->>'self_fictional_cards' is distinct from 'true' or to_regprocedure('public.client_fictional_card_associate(jsonb,uuid)') is null then raise exception 'bolt_migration_012_missing';end if;
 if (public.client_portal_capabilities()->>'schema_version')::integer is distinct from 9 then raise exception 'bolt_schema_version_mismatch';end if;
 if not has_function_privilege('authenticated','public.client_card_associate(jsonb,uuid)','EXECUTE') or has_function_privilege('service_role','public.client_card_associate(jsonb,uuid)','EXECUTE') then raise exception 'bolt_card_rpc_privilege_mismatch';end if;
 if not has_function_privilege('authenticated','public.client_fictional_card_associate(jsonb,uuid)','EXECUTE') or has_function_privilege('anon','public.client_fictional_card_associate(jsonb,uuid)','EXECUTE') or has_function_privilege('service_role','public.client_fictional_card_associate(jsonb,uuid)','EXECUTE') then raise exception 'bolt_card_rpc_privilege_mismatch';end if;
 if has_function_privilege('anon','public.client_portal_snapshot()','EXECUTE')
    or has_function_privilege('authenticated','public.client_admin_snapshot(uuid)','EXECUTE')
    or not has_function_privilege('service_role','public.client_admin_snapshot(uuid)','EXECUTE') then
  raise exception 'bolt_rpc_privilege_mismatch';end if;
 if to_regprocedure('public.client_application_submit(uuid,jsonb,text)') is null
    or to_regprocedure('public.client_application_admin_list(uuid)') is null
    or to_regprocedure('public.client_application_admin_close(uuid,uuid,text)') is null
    or to_regprocedure('public.client_application_cleanup()') is null
    or has_function_privilege('anon','public.client_application_submit(uuid,jsonb,text)','EXECUTE')
    or has_function_privilege('authenticated','public.client_application_submit(uuid,jsonb,text)','EXECUTE')
    or not has_function_privilege('service_role','public.client_application_submit(uuid,jsonb,text)','EXECUTE')
    or has_function_privilege('anon','public.client_application_admin_list(uuid)','EXECUTE')
    or has_function_privilege('authenticated','public.client_application_admin_close(uuid,uuid,text)','EXECUTE')
    or not has_function_privilege('service_role','public.client_application_admin_list(uuid)','EXECUTE')
    or not has_function_privilege('service_role','public.client_application_admin_close(uuid,uuid,text)','EXECUTE') then
  raise exception 'bolt_public_application_rpc_privilege_mismatch';end if;
 if (select count(*) from cron.job where jobname='client-public-application-cleanup')<>1 then
  raise exception 'bolt_public_application_cleanup_not_scheduled';end if;` : `if has_function_privilege('anon','public.group_workspaces()','EXECUTE')
    or not has_function_privilege('authenticated','public.group_workspaces()','EXECUTE') then
  raise exception 'bolt_rpc_privilege_mismatch';end if;`}
end $bolt_verify$;
select '${target}' as target, 'database_catalog_checks_passed' as result;
`;
}

export function installationSql(target) {
  const plan = migrationPlan(target);
  const schema = targets[target].schema;
  const body = plan.map(migration => `-- Source: ${migration.path}\n-- SHA256: ${migration.sha256}\n${migration.sql.replace(/^begin;\s*$/gmi, '').replace(/^commit;\s*$/gmi, '')}`).join('\n');
  const records = plan.map(m => `('${m.name}','${m.sha256}')`).join(',\n');
  return `-- GENERATED by npm run db:prepare:bolt. FRESH ${target.toUpperCase()} database ONLY.
-- Execute as database owner through Bolt's authorized database tooling.
-- All migrations share ONE transaction; a failure must roll everything back.
-- This file does NOT provision Auth services, users, API keys, money or external payments.
begin;
select pg_advisory_xact_lock(726130001);
set local lock_timeout='10s';
set local statement_timeout='120s';
${preflightSql(target)}
${body}
create table ${schema}.installation_migrations (
 name text primary key, sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'), applied_at timestamptz not null default now()
);
alter table ${schema}.installation_migrations enable row level security;
revoke all on ${schema}.installation_migrations from public,anon,authenticated,service_role;
insert into ${schema}.installation_migrations(name,sha256) values ${records};
${verificationSql(target)}
commit;
`;
}

export function prepareKit() {
  const out = resolve(root, '.cache/bolt-database');
  mkdirSync(out, { recursive: true });
  const manifest = { format: 1, freshInstallOnly: true, remoteApplied: false, identityProjectsMustDiffer: true, targets: {} };
  for (const target of Object.keys(targets)) {
    writeFileSync(resolve(out, `${target}-preflight.sql`), preflightSql(target));
    writeFileSync(resolve(out, `${target}-install.sql`), installationSql(target));
    writeFileSync(resolve(out, `${target}-verify.sql`), verificationSql(target));
    manifest.targets[target] = migrationPlan(target).map(({ name, path, sha256 }) => ({ name, path, sha256 }));
  }
  writeFileSync(resolve(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  writeFileSync(resolve(out, 'LIRE-AVANT-INSTALLATION.md'), `# Installation neuve Bolt Database

Ce dossier est généré localement. Aucune base distante n'a été créée ou modifiée.
Lire docs/bolt-database.md dans le dépôt avant toute exécution.

1. Confirmer deux projets d'identité distincts ADMIN et CLIENT, compatibles PostgreSQL/RPC/Auth/PKCE/TOTP.
2. Utiliser l'outil SQL autorisé de Bolt avec un rôle propriétaire, sur les bonnes cibles.
3. Vérifier admin-preflight.sql sur ADMIN et client-preflight.sql sur CLIENT (aucune écriture).
4. Si les vérifications passent, exécuter admin-install.sql sur ADMIN puis client-install.sql sur CLIENT.
   Chaque fichier complet doit être exécuté dans sa transaction unique ; annuler et arrêter à la première erreur.
5. Exécuter admin-verify.sql et client-verify.sql sur leurs cibles respectives.
6. Configurer Auth, le premier propriétaire et les variables du serveur Next.js selon le guide.
7. Recetter les sessions, le MFA, les rôles et les accès croisés avant ouverture.

Le manifeste contient les SHA-256 des migrations sources. Ne pas éditer le SQL généré.
Ne pas utiliser ces installateurs pour mettre à niveau une base existante.
Ne pas fabriquer les objets Auth ou désactiver RLS/MFA si Bolt ne satisfait pas les prérequis.
Aucun utilisateur, fonds initial, paiement, scanner ou service email n'est provisionné.
Ne pas communiquer les clés privées dans le chat ou les enregistrer dans Git.
`);
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`Kit SQL generated locally: ${prepareKit()}`);
  console.log('No remote database changed. Follow docs/bolt-database.md before execution.');
}

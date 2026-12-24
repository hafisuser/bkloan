import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { parseMinor, formatMinor, safeCsvCell } from '../lib/group-finance/model';
import { validateGroupCommand } from '../lib/group-finance/validation';

const OWNER='11111111-1111-4111-8111-111111111111', OPERATOR='22222222-2222-4222-8222-222222222222', REVIEWER='33333333-3333-4333-8333-333333333333', OUTSIDER='44444444-4444-4444-8444-444444444444';
const SPACE='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', OTHER='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', LIVE='cccccccc-cccc-4ccc-8ccc-cccccccccccc';

test('les montants ne passent jamais par les flottants', () => {
  assert.equal(parseMinor('12,34'),'1234'); assert.equal(parseMinor('0.01'),'1'); assert.equal(parseMinor('10000000000.00'),'1000000000000');
  for (const value of ['0','-1','1.001','1e4','NaN','Infinity',' 12','01','10000000000.01']) assert.equal(parseMinor(value),null,value);
  assert.ok(formatMinor('900719925474099301','EUR').includes(',01 EUR'));
  assert.equal(formatMinor('bad','EUR'),'—');
  for (const value of ['=1+2',' +CMD','@SUM(1)','-2','\t=1']) assert.ok(safeCsvCell(value).startsWith("\"'"));
  assert.equal(safeCsvCell('a;\"b'), '"a;\"\"b"');
});

test('commandes serveur fermées et champs financiers validés', () => {
  const form = new FormData();
  for (const [key,value] of Object.entries({ workspace:SPACE,request_id:crypto.randomUUID(),command:'operation_request',kind:'transfer',source_id:OWNER,destination_id:OPERATOR,amount:'20.05',currency:'EUR',reference:'preuve-001',reason:'Transfert interne contrôlé' })) form.set(key,value);
  assert.equal(validateGroupCommand(form)?.data.amount_minor,'2005');
  form.set('destination_id',OWNER); assert.equal(validateGroupCommand(form),null);
  form.set('command','execute_sql'); assert.equal(validateGroupCommand(form),null);
});

test('registre PostgreSQL : permissions, espaces, double validation, intégrité et absence de découvert', async t => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;`);
  await db.exec(readFileSync('supabase/migrations/202611300001_group_finance.sql','utf8'));
  for (const [id,email] of [[OWNER,'owner@example.com'],[OPERATOR,'operator@example.com'],[REVIEWER,'reviewer@example.com'],[OUTSIDER,'outsider@example.com']]) await db.query('insert into auth.users values($1,$2,now())',[id,email]);
  for (const [id,mode] of [[SPACE,'sandbox'],[OTHER,'sandbox'],[LIVE,'internal']]) await db.query('insert into group_private.workspaces(id,label,mode) values($1,$2,$3)',[id,mode+' workspace',mode]);
  for (const [id,role] of [[OWNER,'owner'],[OPERATOR,'operator'],[REVIEWER,'reviewer']]) await db.query('insert into group_private.members values($1,$2,$3,true)',[SPACE,id,role]);
  await db.query('insert into group_private.members values($1,$2,\'owner\',true)',[LIVE,OWNER]);
  const as = async (user:string, aal='aal1') => { await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[user,JSON.stringify({sub:user,aal})]); await db.exec('set role authenticated'); };
  const command = async (action:string,data:Record<string,unknown>,workspace=SPACE,key=crypto.randomUUID()) => {
    const result = await db.query<{result:{id:string}}>('select public.group_mutate($1,$2,$3::jsonb,$4) as result',[workspace,action,JSON.stringify({reason:'Test justificatif de gestion',...data}),key]);return result.rows[0].result;
  };
  const snapshot = async (workspace=SPACE) => (await db.query<{data:any}>('select public.group_snapshot($1) as data',[workspace])).rows[0].data;
  let clientA:string, clientB:string, accountA:string, accountB:string, deposit:string, withdrawal:string;
  await t.test('accès direct aux tables interdit, anonyme et non-membre refusés', async () => {
    await as(OUTSIDER); await assert.rejects(db.query('select * from group_private.clients'),/permission denied/);
    await assert.rejects(snapshot(),/group_access_denied/);
    await db.exec('set role anon'); await assert.rejects(db.query('select public.group_workspaces()'),/permission denied/);
  });
  await t.test('MFA imposé en base pour l’espace interne, même en appel RPC direct', async () => {
    await as(OWNER); await assert.rejects(snapshot(LIVE),/group_mfa_required/);
    await as(OWNER,'aal2'); assert.equal((await snapshot(LIVE)).metrics.clients,0);
    const liveClient=(await command('client_create',{kind:'person',name:'Membre interne',email:'interne@example.com'},LIVE)).id;
    await assert.rejects(command('client_status',{id:liveClient,status:'active'},LIVE),/group_kyc_required/);
    await command('client_kyc',{id:liveClient,status:'verified'},LIVE);await command('client_status',{id:liveClient,status:'active'},LIVE);
    await command('account_create',{client_id:liveClient,kind:'current',currency:'CHF',region:'LV'},LIVE);
    const liveAccount=(await snapshot(LIVE)).accounts[0];assert.ok(liveAccount.number.startsWith('INT-'));
    await command('client_update',{id:liveClient,name:'Identité modifiée',email:'interne@example.com'},LIVE);
    assert.equal((await snapshot(LIVE)).clients[0].kyc,'pending');assert.equal((await snapshot(LIVE)).clients[0].status,'pending');
    await assert.rejects(command('operation_request',{kind:'deposit',amount_minor:'100',currency:'CHF',source_id:'',destination_id:liveAccount.id,reference:'identite-changee'},LIVE),/group_account_not_ready/);
    await assert.rejects(command('operation_request',{kind:'deposit',amount_minor:'100',currency:'CHF',source_id:'',destination_id:liveAccount.id,reference:'hors-espace'},SPACE),/group_account_not_ready/);
    assert.equal((await snapshot()).metrics.clients,0);
  });
  await t.test('création des membres et comptes internes sans IBAN ni solde initial', async () => {
    await as(OPERATOR);
    clientA=(await command('client_create',{kind:'person',name:'Membre A',email:'a@example.com'})).id;
    clientB=(await command('client_create',{kind:'business',name:'Entreprise B',email:'b@example.com'})).id;
    await assert.rejects(command('account_create',{client_id:clientA,kind:'current',currency:'EUR',region:'FR'}),/group_client_not_ready/);
    await as(REVIEWER);
    for (const id of [clientA,clientB]) await command('client_status',{id,status:'active'});
    await as(OPERATOR);
    accountA=(await command('account_create',{client_id:clientA,kind:'current',currency:'EUR',region:'FR'})).id;
    accountB=(await command('account_create',{client_id:clientB,kind:'business',currency:'EUR',region:'DE'})).id;
    const data=await snapshot();assert.ok(data.accounts.every((a:any)=>a.balance_minor==='0'&&a.number.startsWith('TEST-')));
    await assert.rejects(command('account_create',{client_id:clientA,kind:'current',currency:'EUR',region:'FR'},OTHER),/group_access_denied/);
  });
  await t.test('saisie idempotente ; aucune auto-validation ni modification du solde avant accord', async () => {
    await as(OWNER);const key=crypto.randomUUID();const input={kind:'deposit',amount_minor:'10000',currency:'EUR',source_id:'',destination_id:accountA,reference:'preuve-entree-001'};
    deposit=(await command('operation_request',input,SPACE,key)).id;
    assert.equal((await command('operation_request',input,SPACE,key)).id,deposit);
    await assert.rejects(command('operation_request',{...input,amount_minor:'20000'},SPACE,key),/group_idempotency_conflict/);
    await assert.rejects(command('operation_approve',{id:deposit}),/group_second_person_required/);
    assert.equal((await snapshot()).accounts.find((a:any)=>a.id===accountA).balance_minor,'0');
    await as(REVIEWER);await command('operation_approve',{id:deposit});
    assert.equal((await snapshot()).accounts.find((a:any)=>a.id===accountA).balance_minor,'10000');
    await assert.rejects(command('operation_approve',{id:deposit}),/group_operation_not_pending/);
  });
  await t.test('rôles limités, devise incorrecte refusée et transfert équilibré', async () => {
    await as(REVIEWER);await assert.rejects(command('client_create',{kind:'person',name:'Interdit',email:'x@example.com'}),/group_access_denied/);
    await as(OPERATOR);await assert.rejects(command('operation_request',{kind:'transfer',amount_minor:'100',currency:'GBP',source_id:accountA,destination_id:accountB,reference:'devise-invalide'}),/group_account_not_ready/);
    const transfer=(await command('operation_request',{kind:'transfer',amount_minor:'6000',currency:'EUR',source_id:accountA,destination_id:accountB,reference:'transfert-001'})).id;
    await as(REVIEWER);await command('operation_approve',{id:transfer});const data=await snapshot();
    assert.equal(data.accounts.find((a:any)=>a.id===accountA).balance_minor,'4000');assert.equal(data.accounts.find((a:any)=>a.id===accountB).balance_minor,'6000');
    assert.equal(data.balances.find((b:any)=>b.currency==='EUR').amount_minor,'10000');
  });
  await t.test('solde recalculé à chaque approbation ; deuxième retrait concurrent logique refusé', async () => {
    await as(OPERATOR);const input={kind:'withdrawal',amount_minor:'3000',currency:'EUR',source_id:accountA,destination_id:'',reference:'retrait-001'};
    const a=(await command('operation_request',input)).id;withdrawal=a;const b=(await command('operation_request',{...input,reference:'retrait-002'})).id;
    await as(REVIEWER);await command('operation_approve',{id:a});await assert.rejects(command('operation_approve',{id:b}),/group_insufficient_balance/);
    assert.equal((await snapshot()).accounts.find((a:any)=>a.id===accountA).balance_minor,'1000');
    await command('operation_reject',{id:b});
  });
  await t.test('contre-écriture soumise à validation, sans effacement de l’original', async () => {
    await as(OPERATOR);const reversal=(await command('operation_reverse',{id:withdrawal})).id;
    await assert.rejects(command('operation_reverse',{id:withdrawal}),/unique/);
    await as(REVIEWER);await command('operation_approve',{id:reversal});const data=await snapshot();
    assert.equal(data.operations.find((op:any)=>op.id===withdrawal).status,'posted');
    assert.equal(data.operations.find((op:any)=>op.id===reversal).reversal_of,withdrawal);
    assert.equal(data.accounts.find((a:any)=>a.id===accountA).balance_minor,'4000');
  });
  await t.test('seul le propriétaire habilite, ses propres droits restent protégés', async () => {
    await as(OPERATOR);await assert.rejects(command('member_set',{email:'reviewer@example.com',role:'operator',active:'true'}),/group_access_denied/);
    await as(OWNER);await assert.rejects(command('member_set',{email:'owner@example.com',role:'auditor',active:'false'}),/group_member_not_eligible/);
    await command('member_set',{email:'operator@example.com',role:'auditor',active:'true'});
    await as(OPERATOR);assert.ok((await snapshot()).metrics.clients>0);
    await assert.rejects(command('notice_draft',{title:'Message',body:'Contenu du brouillon'}),/group_access_denied/);
    await as(OWNER);await command('member_set',{email:'operator@example.com',role:'operator',active:'true'});
  });
  await t.test('blocage pris en compte avant comptabilisation, clôture non nulle refusée', async () => {
    await as(OPERATOR);const id=(await command('operation_request',{kind:'transfer',amount_minor:'100',currency:'EUR',source_id:accountA,destination_id:accountB,reference:'blocage-001'})).id;
    await as(REVIEWER);await command('client_status',{id:clientA,status:'blocked'});await assert.rejects(command('operation_approve',{id}),/group_account_not_ready/);
    await assert.rejects(command('account_status',{id:accountB,status:'closed'}),/group_account_not_empty/);
    await assert.rejects(command('client_status',{id:clientB,status:'archived'}),/group_close_accounts_first/);
    await command('operation_reject',{id});
  });
  await t.test('journal et écritures immuables ; aucune donnée exposée à un non-membre', async () => {
    await db.exec('reset role');await assert.rejects(db.exec("update group_private.entries set amount_minor=1"),/group_immutable_record/);
    await assert.rejects(db.exec("delete from group_private.audit"),/group_immutable_record/);
    await assert.rejects(db.exec("update group_private.operations set status='posted' where status='rejected'"),/group_unbalanced_posting/);
    const sums=await db.query<{sum:string}>('select sum(amount_minor)::text as sum from group_private.entries');assert.equal(sums.rows[0].sum,'0');
    await as(OUTSIDER);await assert.rejects(snapshot(),/group_access_denied/);
    assert.deepEqual((await db.query<{data:unknown[]}>('select public.group_workspaces() as data')).rows[0].data,[]);
  });
  await db.close();
});


test('Données, mutations et MFA restent gardées et ne collectent pas le formulaire public', () => {
  for (const path of ['lib/group-finance/actions.ts','lib/group-finance/data.ts','lib/admin/mfa-actions.ts','app/admin/(protected)/securite/page.tsx']) assert.match(readFileSync(path,'utf8'), /await requireAdmin\(\)/);
  const mfa=readFileSync('lib/admin/mfa-actions.ts','utf8');
  assert.match(mfa,/factor.id === factorId/);assert.match(mfa,/mfa.challenge/);assert.match(mfa,/mfa.verify/);
  assert.doesNotMatch(mfa,/console\.|localStorage|service_role/);
  assert.match(readFileSync('.env.example','utf8'),/GROUP_FINANCE_ENABLED=false/);
  const application=readFileSync('components/ApplicationForm.tsx','utf8');assert.doesNotMatch(application,/group_mutate|supabase|localStorage/);assert.match(application,/fetch\('\/api\/applications'/);assert.match(readFileSync('app/api/applications/route.ts','utf8'),/validTurnstile/);
  const migration=readFileSync('supabase/migrations/202611300001_group_finance.sql','utf8');
  assert.match(migration,/for update/);assert.match(migration,/deferrable initially deferred/);
  assert.doesNotMatch(migration,/service_role|grant .*on.*table.*to authenticated/i);
});

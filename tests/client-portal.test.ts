import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { availableMinor,currencyTotals,filterTransactions,validatePortalCommand } from '../lib/client-portal/model';
import { clientDemoSnapshot } from '../lib/client-portal/demo';
import { statementCsv,statementExcel,statementRows } from '../lib/client-portal/exports';
const A='10000000-0000-4000-8000-000000000001',B='10000000-0000-4000-8000-000000000002',C='10000000-0000-4000-8000-000000000003',U='10000000-0000-4000-8000-000000000004';
const AA='20000000-0000-4000-8000-000000000001',AB='20000000-0000-4000-8000-000000000002',BA='20000000-0000-4000-8000-000000000003',AC='20000000-0000-4000-8000-000000000004';
test('client : calcul exact par devise, disponible, recherche et fixtures cohérentes',()=>{
 const s=clientDemoSnapshot();for(const a of s.accounts){assert.equal(s.transactions.filter(t=>t.account_id===a.id).reduce((n,t)=>n+BigInt(t.amount_minor),BigInt(0)).toString(),a.balance_minor);assert.equal(availableMinor(a),(BigInt(a.balance_minor)-BigInt(a.reserved_minor)).toString());}
 assert.equal(availableMinor({...s.accounts[0],status:'blocked'}),'0');assert.equal(currencyTotals(s.accounts).length,2);assert.equal(currencyTotals(s.accounts).find(t=>t.currency==='CHF')?.balance,'420000');
 const selected=filterTransactions(s.transactions,{query:'projet',from:'2026-11-25',to:'2026-11-25',kind:'transfer',account:''});assert.equal(selected.length,2);
 s.accounts[0].balance_minor='9';assert.notEqual(clientDemoSnapshot().accounts[0].balance_minor,'9');
});
test('client : validation des demandes et exports Excel sans formule',()=>{
 const f=new FormData();for(const [k,v] of Object.entries({command:'withdrawal',request_id:crypto.randomUUID(),account_id:AA,amount:'15,25',reference:'Mon retrait',name:'Camille Test',address:'12 rue Test, Paris',email:'camille@example.test',phone:'+33 123456789',iban:'FR1420041010050500013M02606',bic:'PSSTFRPPXXX',bank_name:'Banque Exemple',bank_address:'10 rue Test, Paris',confirmation:'on'}))f.set(k,v);
 assert.equal(validatePortalCommand(f)?.data.amount_minor,'1525');for(const bad of ['0','-1','NaN','1.222','1e5']){f.set('amount',bad);assert.equal(validatePortalCommand(f),null);}
 f.set('amount','15');f.delete('confirmation');assert.equal(validatePortalCommand(f),null);
 const rows=[['2026-11-30','=HYPERLINK("x")','< & >','@CMD','-1','EUR']];assert.ok(statementCsv(rows).includes("'=HYPERLINK"));assert.ok(statementExcel(rows).includes('&lt; &amp; &gt;'));assert.doesNotMatch(statementExcel(rows),/ss:Formula/);assert.match(statementExcel(rows),/ss:Type="String"/);
 assert.equal(statementRows(clientDemoSnapshot().transactions,clientDemoSnapshot().accounts).length,15);
});
test('client : routes, actions et démo isolées des habilitations administrateur',()=>{
 for(const p of ['lib/client-portal/data.ts','lib/client-portal/actions.ts','lib/client-portal/security-actions.ts','app/espace-client/compte/[section]/page.tsx'])assert.match(readFileSync(p,'utf8'),/await requireClient\(\)/);
 assert.doesNotMatch(readFileSync('lib/client-portal/data.ts','utf8'),/Demo|service_role|createAdmin/);
 assert.doesNotMatch(readFileSync('components/client-portal/ClientDemo.tsx','utf8'),/localStorage|sessionStorage|fetch\(|document.cookie/);
 assert.match(readFileSync('components/client-portal/PortalForm.tsx','utf8'),/demo\?local:submitPortalRequest/);
 assert.match(readFileSync('components/client-portal/PortalForm.tsx','utf8'),/disabled=\{!hydrated\|\|!enabled\|\|demo\|\|pending\}/);
 assert.match(readFileSync('lib/client/actions.ts','utf8'),/assurance\?\.nextLevel === 'aal2'/);
 const application=readFileSync('components/ApplicationForm.tsx','utf8');assert.doesNotMatch(application,/supabase|createClientAuthClient|sessionStorage|localStorage/);assert.match(application,/fetch\('\/api\/applications'/);assert.match(readFileSync('app/api/applications/route.ts','utf8'),/validTurnstile/);
});
test('client PostgreSQL : isolation, réservations, MFA, idempotence et demandes sans exécution',async t=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create table auth.mfa_factors(id uuid primary key default gen_random_uuid(),user_id uuid,status text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;`);
 await db.exec(readFileSync('supabase/client-migrations/202611300002_client_portal.sql','utf8'));
 for(const id of [A,B,C,U])await db.query('insert into auth.users values($1,$2,$3)',[id,id+'@example.test',id===U?null:'2026-11-01']);
 for(const id of [A,B,U])await db.query("insert into client_private.profiles(user_id,name,address,kyc) values($1,'Test Profil','Une adresse de test','verified')",[id]);
 for(const [id,user,number,currency]of [[AA,A,'INT-CLIENT-A-001','EUR'],[AB,A,'INT-CLIENT-A-002','EUR'],[BA,B,'INT-CLIENT-B-001','EUR'],[AC,A,'INT-CLIENT-A-CHF','CHF']])await db.query("insert into client_private.accounts(id,user_id,number,label,currency) values($1,$2,$3,'Compte de test',$4)",[id,user,number,currency]);
 await db.query("insert into client_private.transactions(account_id,kind,amount_minor,reference,external_reference) values($1,'deposit',10000,'Import source vérifiée','source-0001')",[AA]);
 await db.query("insert into client_private.transactions(account_id,kind,amount_minor,reference,external_reference) values($1,'deposit',888888,'Autre client privé','source-0002')",[BA]);
 const as=async(user:string,aal='aal2')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[user,JSON.stringify({sub:user,aal})]);await db.exec('set role authenticated');};
 const snap=async()=>(await db.query<{s:any}>('select public.client_portal_snapshot() s')).rows[0].s;
 const command=async(cmd:string,data:Record<string,string>,id=crypto.randomUUID())=>(await db.query<{s:any}>('select public.client_portal_command($1,$2::jsonb,$3) s',[cmd,JSON.stringify(data),id])).rows[0].s;
 const debit={account_id:AA,amount_minor:'3000',reference:'Retrait vérifié',method:'manual'};let request:string,beneficiary:string;
 await t.test('aucun accès anonyme, tables et schéma privés',async()=>{
  await db.exec('set role anon');await assert.rejects(snap(),/permission denied/);await as(A);await assert.rejects(db.query('select * from client_private.accounts'),/permission denied/);await assert.rejects(db.query("select client_private.balance($1)",[BA]),/permission denied/);
 });
 await t.test('identité confirmée et rattachement explicite exigés',async()=>{await as(C);await assert.rejects(snap(),/portal_unlinked/);await as(U);await assert.rejects(snap(),/portal_access_denied/);});
 await t.test('lecture strictement limitée au propriétaire, aucun email ou identité tiers',async()=>{await as(A);const s=await snap();assert.equal(s.accounts.length,3);assert.equal(s.transactions.length,1);assert.ok(!JSON.stringify(s).includes(BA));assert.ok(!JSON.stringify(s).includes('888888'));assert.equal(s.accounts.find((a:any)=>a.id===AB).balance_minor,'0');});
 await t.test('2FA obligatoire pour les demandes financières, même sans facteur inscrit',async()=>{await as(A,'aal1');await assert.rejects(command('withdrawal',debit),/portal_mfa_required/);await db.exec('reset role');await db.query("insert into auth.mfa_factors(user_id,status) values($1,'verified')",[A]);await as(A,'aal1');await assert.rejects(snap(),/portal_mfa_required/);await as(A);});
 await t.test('réservation et idempotence sans modification du solde',async()=>{
  const id=crypto.randomUUID();request=(await command('withdrawal',debit,id)).id;assert.equal((await command('withdrawal',debit,id)).id,request);await assert.rejects(command('withdrawal',{...debit,amount_minor:'3001'},id),/portal_idempotency_conflict/);
  const s=await snap();assert.equal(s.accounts[0].balance_minor,'10000');assert.equal(s.accounts[0].reserved_minor,'3000');assert.equal(s.transactions.length,1);assert.equal(s.requests.length,1);assert.equal(s.notifications.length,1);
  await assert.rejects(command('withdrawal',{...debit,amount_minor:'7001'}),/portal_insufficient_balance/);
 });
 await t.test('comptes tiers, destination propre/devise et champs forgés refusés',async()=>{
  await assert.rejects(command('withdrawal',{...debit,account_id:BA}),/portal_account_invalid/);
  await assert.rejects(command('withdrawal',{...debit,user_id:B}),/portal_invalid/);
  await assert.rejects(command('transfer',{account_id:AA,amount_minor:'10',reference:'Test de devise',destination:'INT-CLIENT-A-CHF'}),/portal_account_invalid/);
  await assert.rejects(command('transfer',{account_id:AA,amount_minor:'10',reference:'Test de soi',destination:'INT-CLIENT-A-001'}),/portal_account_invalid/);
  await assert.rejects(command('execute_sql',{message:'drop table'}),/portal_invalid/);
  for(const bad of ['0','-100','1.5','1e5','1000000000001'])await assert.rejects(command('withdrawal',{...debit,amount_minor:bad}),/portal_invalid/);
 });
 await t.test('bénéficiaires internes, transferts vers soi ou bénéficiaire autorisé',async()=>{
  await assert.rejects(command('transfer',{account_id:AA,amount_minor:'10',reference:'Sans bénéficiaire',destination:'INT-CLIENT-B-001'}),/portal_account_invalid/);
  beneficiary=(await command('beneficiary_add',{name:'Bénéficiaire Test',number:'INT-CLIENT-B-001'})).id;
  await command('transfer',{account_id:AA,amount_minor:'1000',reference:'Autre membre autorisé',destination:'INT-CLIENT-B-001'});
  await command('transfer',{account_id:AA,amount_minor:'1000',reference:'Mon autre compte',destination:'INT-CLIENT-A-002'});
  await command('beneficiary_update',{id:beneficiary,name:'Nouveau libellé',number:'INT-CLIENT-B-001'});assert.equal((await snap()).beneficiaries[0].name,'Nouveau libellé');assert.equal((await snap()).accounts[0].reserved_minor,'5000');assert.equal((await snap()).accounts[0].balance_minor,'10000');
 });
 await t.test('annulation et marquage lu limités au propriétaire',async()=>{
  const note=(await snap()).notifications[0].id;await as(B);await assert.rejects(command('cancel',{id:request}),/portal_not_pending/);await assert.rejects(command('notification_read',{id:note}),/portal_access_denied/);await assert.rejects(command('beneficiary_delete',{id:beneficiary}),/portal_access_denied/);await assert.rejects(command('beneficiary_update',{id:beneficiary,name:'Nom interdit',number:'INT-CLIENT-B-001'}),/portal_access_denied/);
  assert.equal((await snap()).requests.length,0);await as(A);await command('cancel',{id:request});assert.equal((await snap()).accounts[0].reserved_minor,'2000');await command('notification_read',{id:note});assert.equal((await snap()).notifications.find((n:any)=>n.id===note).read,true);
  await assert.rejects(command('cancel',{id:request}),/portal_not_pending/);
 });
 await t.test('profil soumis à contrôle, pas d’auto-validation d’identité',async()=>{
  await command('profile_change',{name:'Nouveau Nom',address:'Nouvelle adresse de test',phone:'+33 1 00 00 00 00'});assert.equal((await snap()).profile.name,'Test Profil');assert.equal((await snap()).profile.kyc,'verified');
  await assert.rejects(command('profile_change',{name:'Nouveau Nom',address:'Nouvelle adresse',phone:''}),/portal_duplicate/);
  await assert.rejects(command('profile_change',{name:'Nom',address:'Adresse complète',phone:'bad<script>'}),/portal_invalid/);
 });
 await t.test('dépôt ne crédite pas, clôture non nulle refusée, demandes et messages privés',async()=>{
  await command('deposit',{...debit,amount_minor:'4500'});assert.equal((await snap()).accounts[0].balance_minor,'10000');
  await assert.rejects(command('account_close',{account_id:AA}),/portal_account_not_empty/);await assert.rejects(command('account_close',{account_id:AB}),/portal_account_not_empty/);await command('account_close',{account_id:AC});await assert.rejects(command('deposit',{...debit,account_id:AC}),/portal_account_invalid/);
  await command('support',{message:'Merci pour votre assistance privée.'});const support=(await snap()).requests.find((r:any)=>r.kind==='support');
  await db.exec('reset role');await db.query("insert into client_private.messages(request_id,body) values($1,'Réponse privée')",[support.id]);await as(B);assert.equal((await snap()).messages.length,0);await as(A);assert.equal((await snap()).messages.length,1);
 });
 await t.test('historique et journal immuables même pour une console, changements de statut notifiés',async()=>{
  await db.exec('reset role');await assert.rejects(db.exec("update client_private.transactions set amount_minor=0"),/portal_immutable/);await assert.rejects(db.exec('delete from client_private.commands'),/portal_immutable/);
  const count=(await db.query<{n:number}>('select count(*)::int n from client_private.notifications')).rows[0].n;
  await db.query("update client_private.requests set status='rejected' where id=(select id from client_private.requests where kind='transfer' limit 1)");assert.ok((await db.query<{n:number}>('select count(*)::int n from client_private.notifications')).rows[0].n>count);
  await db.query("update client_private.profiles set name='Autre identité' where user_id=$1",[A]);await as(A);assert.equal((await snap()).profile.kyc,'pending');await assert.rejects(command('withdrawal',debit),/portal_kyc_required/);
 });
 await t.test('blocage immédiat, aucune auto-réactivation, assistance toujours possible',async()=>{
  const frozen=(await command('freeze',{message:'Activité suspecte sur mon espace privé.'})).id;assert.equal((await snap()).profile.status,'blocked');await assert.rejects(command('withdrawal',debit),/portal_blocked/);await assert.rejects(command('cancel',{id:frozen}),/portal_not_pending/);await assert.rejects(command('unfreeze',{}),/portal_blocked/);await command('suspicious',{message:'Voici les détails de mon signalement.'});await command('support',{message:'Je souhaite vérifier mon accès bloqué.'});
 });
 await t.test('limitation de débit persistante par utilisateur',async()=>{
  await as(B);for(let i=0;i<30;i++)await command('support',{message:'Message de test du quota '+i});await assert.rejects(command('support',{message:'Message au-delà de la limite'}),/portal_rate_limit/);
 });
 }finally{await db.close();}
});

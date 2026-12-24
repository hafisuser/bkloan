import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { PGlite } from '@electric-sql/pglite';
import { installationSql, verificationSql } from '../scripts/database/bolt-kit.mjs';
import { CARD_REVEAL_MS, cardRevealSeconds, validateClientCard, validateFictionalCard, isFictionalCard } from '@/lib/client-portal/cards';
import ClientCardPreview from '@/components/client-portal/ClientCardPreview';
import { clientDemoSnapshot } from '@/lib/client-portal/demo';
import { renderToStaticMarkup } from './helpers/render';
import { LOCALES, translator } from '@/lib/i18n/core';
const A = 'b0000000-0000-4000-8000-000000000001', B = 'b0000000-0000-4000-8000-000000000002';
function pgliteClientInstall(){return installationSql('client').replace(/^create extension if not exists pg_cron with schema pg_catalog;$/gm,'');}
const metadata = { issuer: 'Banque de démonstration', last4: '4242', expiry_month: '12', expiry_year: String(new Date().getUTCFullYear() + 2), currency: 'EUR' };
function form(extra: Record<string, string> = {}) { const result = new FormData(); for (const [key, value] of Object.entries({ request_id: crypto.randomUUID(), ...metadata, ...extra })) result.set(key, value); return result; }

test('carte personnelle : seuls cinq champs de référence masquée et une clé idempotente sont acceptés', () => {
  assert.deepEqual(validateClientCard(form())?.data, metadata);
  const invalid: Record<string, string>[] = [{ last4: '4242424242424242' }, { last4: '123' }, { last4: 'abcd' }, { issuer: 'Banque 4242 4242 4242 4242' }, { issuer: 'Banque\nCVV' }, { expiry_month: '13' }, { expiry_year: '2001' }, { expiry_year: '2099' }, { currency: 'BTC' }, { request_id: 'bad' }, { user_id: B }, { cardholder: 'Autre personne' }, { status: 'active' }, { mode: 'internal_record' }, { pan: '4242424242424242' }, { cvv: '123' }, { pin: '1234' }];
  for (const extra of invalid) assert.equal(validateClientCard(form(extra)), null, JSON.stringify(Object.keys(extra)));
  const duplicate = form(); duplicate.append('last4', '1234'); assert.equal(validateClientCard(duplicate), null);
  const file = form(); file.set('issuer', new Blob(['not a name'])); assert.equal(validateClientCard(file), null);
  assert.ok(validateClientCard(form({ expiry_year: '2026', expiry_month: '11' }), new Date('2026-11-30T23:59:59Z')));
  assert.equal(validateClientCard(form({ expiry_year: '2026', expiry_month: '10' }), new Date('2026-11-01T00:00:00Z')), null);
});

test('cartes fictives : numéro complet 0000 uniquement, CVV fictif, couleur et confirmation obligatoires', () => {
  const values = { request_id: crypto.randomUUID(), issuer: 'Émetteur fictif', fictional_number: '0000000012344242', fictional_cvv: '123', expiry_month: '12', expiry_year: String(new Date().getUTCFullYear()+2), currency: 'EUR', appearance: 'forest', fictional_confirmation: 'on' };
  const make = (extra: Record<string,string> = {}) => { const f=new FormData(); for(const [k,v] of Object.entries({...values,...extra})) f.set(k,v);return f; };
  const parsed=validateFictionalCard(make()); assert.ok(parsed);assert.equal(parsed.data.last4,'4242');assert.equal(parsed.data.fictional_cvv,'123');assert.ok(isFictionalCard(parsed.data));
  const invalid:Record<string,string>[]=[{fictional_number:'4242424242424242'},{fictional_number:'5555555555554444'},{fictional_number:'0000123'},{fictional_number:'000000001234abcd'},{fictional_cvv:'12'},{fictional_cvv:'1234'},{appearance:'red'},{fictional_confirmation:'off'},{user_id:B},{pan:'4242424242424242'},{cvv:'123'},{last4:'9999'}];
  for(const row of invalid) assert.equal(validateFictionalCard(make(row)),null);
  assert.ok(validateFictionalCard(make({fictional_number:'0000 0000 1234 4242'})));
  const f=make();f.append('fictional_cvv','999');assert.equal(validateFictionalCard(f),null);
  const sample={...clientDemoSnapshot().cards![0],fictional_number:'0000000012344242',fictional_cvv:'123',appearance:'forest'};
  const hidden=renderToStaticMarkup(createElement(ClientCardPreview,{card:sample}));
  assert.ok(hidden.includes('hf-reference-card')); assert.doesNotMatch(hidden,/0000 0000 1234 4242|hf-card-fictional-cvv/);
});

test('aperçu : durée d’une minute entière, masquage par défaut et textes accessibles dans les quatre langues', () => {
  assert.equal(CARD_REVEAL_MS, 60_000);
  const start = 10_000, deadline = start + CARD_REVEAL_MS;
  assert.equal(cardRevealSeconds(deadline, start), 60);
  assert.equal(cardRevealSeconds(deadline, deadline - 1), 1);
  assert.equal(cardRevealSeconds(deadline, deadline), 0);
  assert.equal(cardRevealSeconds(deadline, deadline + 300_000), 0);
  for (const locale of LOCALES) {
    const card = { ...clientDemoSnapshot().cards![0], cardholder: 'TITULAIRE_NON_VISIBLE', issuer: 'EMETTEUR_NON_VISIBLE' };
    const html = renderToStaticMarkup(createElement(ClientCardPreview, { card }), locale);
    assert.match(html, /aria-haspopup="dialog"/);
    assert.ok(html.includes(translator(locale)('Voir les informations · 60 s')));
    assert.ok(html.includes('4242'));
    assert.ok(html.includes('TITULAIRE_NON_VISIBLE'));
    assert.doesNotMatch(html, /0000 0000 1234 4242|<dialog|hf-card-fictional-cvv/);
  }
  const preview = readFileSync('components/client-portal/ClientCardPreview.tsx', 'utf8');
  assert.match(preview, /visibilitychange/); assert.match(preview, /clearTimeout/); assert.match(preview, /clearInterval/);
  assert.doesNotMatch(preview, /localStorage|sessionStorage|fetch\(/);
  const action = readFileSync('lib/client-portal/card-actions.ts', 'utf8');
  assert.match(action, /await requireClient\(\)/); assert.match(action, /self_card_association !== true/);
  assert.doesNotMatch(action, /console\.|service_role|createClientService/);
});

test('association PostgreSQL : propriétaire issu du JWT, MFA/KYC, idempotence et absence de mouvement financier', async t => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}');
      create table auth.mfa_factors(id uuid primary key default gen_random_uuid(),user_id uuid,status text);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
      create schema cron;create sequence cron.job_seq;create table cron.job(jobid bigint primary key,jobname text not null);
      create function cron.unschedule(p_jobid bigint) returns boolean language plpgsql as $$begin delete from cron.job where jobid=p_jobid;return found;end$$;
      create function cron.schedule(p_jobname text,p_schedule text,p_command text) returns bigint language plpgsql as $$declare n bigint;begin n:=nextval('cron.job_seq');insert into cron.job values(n,p_jobname);return n;end$$;`);
    await db.exec(pgliteClientInstall());
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'a@example.test',now()),($2,'b@example.test',now())", [A, B]);
    const as = async (user = A, aal = 'aal2', role = 'authenticated') => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)", [user, JSON.stringify({ sub: user, aal })]); await db.exec('set role ' + role); };
    const call = async (data: Record<string, unknown> = metadata, key = crypto.randomUUID()) => (await db.query<{ value: { id: string; status: string } }>('select public.client_card_associate($1::jsonb,$2) value', [JSON.stringify(data), key])).rows[0].value;
    const snapshot = async () => (await db.query<{ value: { cards: { id: string; cardholder: string; source: string }[] } }>('select public.client_portal_snapshot() value')).rows[0].value;
    await t.test('capacité additive, anon/service interdits et tables privées inaccessibles', async () => {
      await as();
      assert.equal((await db.query<{ v: boolean }>("select (public.client_portal_capabilities()->>'self_card_association')::boolean v")).rows[0].v, true);
      await assert.rejects(db.query('select * from client_private.card_records'), /permission denied/);
      await as(A, 'aal2', 'anon'); await assert.rejects(call(), /permission denied/);
      await as(A, 'aal2', 'service_role'); await assert.rejects(call(), /permission denied/);
    });
    await t.test('profil en attente, KYC incomplet, session aal1 et email non confirmé refusés', async () => {
      await as(); await assert.rejects(call(), /portal_blocked/);
      await db.exec('reset role'); await db.query("update client_private.profiles set status='active' where user_id=$1", [A]);
      await as(); await assert.rejects(call(), /portal_kyc_required/);
      await db.exec('reset role'); await db.query("update client_private.profiles set kyc='verified' where user_id=$1", [A]);
      await as(A, 'aal1'); await assert.rejects(call(), /portal_mfa_required/);
      await db.exec('reset role'); await db.query('update auth.users set email_confirmed_at=null where id=$1', [A]);
      await as(); await assert.rejects(call(), /portal_access_denied/);
      await db.exec('reset role'); await db.query('update auth.users set email_confirmed_at=now() where id=$1', [A]);
    });
    let firstId = '';
    await t.test('association propre, rejeu identique sans doublon et tentative de changement de données refusée', async () => {
      await as(); const key = crypto.randomUUID(), first = await call(metadata, key); firstId = first.id;
      assert.deepEqual(await call(metadata, key), first);
      await assert.rejects(call({ ...metadata, last4: '1234' }, key), /portal_idempotency_conflict/);
      const cards = (await snapshot()).cards; assert.equal(cards.length, 1); assert.equal(cards[0].source, 'client');
      await db.exec('reset role'); const profile = (await db.query<{ name: string }>('select name from client_private.profiles where user_id=$1', [A])).rows[0]; assert.equal(cards[0].cardholder, profile.name);
      await as(B); assert.deepEqual((await snapshot()).cards, []);
    });
    await t.test('RPC directe : champs secrets, usurpation de propriétaire et dates invalides refusés', async () => {
      await as();
      for (const extra of [{ user_id: B }, { cardholder: 'Autre' }, { cvv: '123' }, { pan: '4242424242424242' }, { source: 'admin' }, { last4: '4242424242424242' }, { issuer: 'Banque 4242-4242-4242-4242' }, { expiry_month: '00' }, { issuer: null }]) await assert.rejects(call({ ...metadata, ...extra }), /portal_invalid/);
      await assert.rejects(call({ ...metadata, expiry_year: '2001' }), /portal_card_expiry/);
      await assert.rejects(call(), /portal_card_duplicate/);
      await db.exec('reset role'); await db.query("update client_private.profiles set status='blocked' where user_id=$1", [A]);
      await as(); await assert.rejects(call(), /portal_blocked/);
      await db.exec('reset role'); await db.query("update client_private.profiles set status='active' where user_id=$1", [A]);
    });
    await t.test('cartes fictives : accès privé client/admin, rejet des vrais numéros et rejeu intégral contrôlé', async () => {
      await db.exec('reset role');await db.query("update client_private.profiles set status='active',kyc='verified' where user_id=$1",[B]);
      const fake={...metadata,last4:'9876',fictional_number:'0000000012349876',fictional_cvv:'987',appearance:'forest'};
      const fictional=async(data:Record<string,unknown>=fake,key=crypto.randomUUID())=>(await db.query<{v:{id:string}}>('select public.client_fictional_card_associate($1::jsonb,$2) v',[JSON.stringify(data),key])).rows[0].v;
      await as(B);const before=(await snapshot() as unknown as {notifications:unknown[]}).notifications.length;const key=crypto.randomUUID(),created=await fictional(fake,key);assert.deepEqual(await fictional(fake,key),created);assert.equal((await snapshot() as unknown as {notifications:unknown[]}).notifications.length,before+1);
      for(const changes of [{fictional_cvv:'123'},{appearance:'plum'},{fictional_number:'0000999912349876'}]) await assert.rejects(fictional({...fake,...changes},key),/portal_idempotency_conflict/);
      await assert.rejects(fictional({...fake,fictional_number:'4242424242424242',last4:'4242'}),/portal_fictional_card_required/);
      await assert.rejects(fictional({...fake,user_id:A}),/portal_invalid/);
      await assert.rejects(fictional({...fake,fictional_cvv:null}),/portal_invalid/);
      const own=await db.query<{v:any}>('select public.client_portal_snapshot() v');assert.equal(own.rows[0].v.cards[0].fictional_number,fake.fictional_number);assert.equal(own.rows[0].v.cards[0].fictional_cvv,'987');
      await as();assert.ok(!JSON.stringify(await snapshot()).includes(fake.fictional_number));
      await db.exec('reset role');
      const journal=(await db.query<{data:unknown}>('select data from client_private.commands where user_id=$1 and request_id=$2',[B,key])).rows[0].data;assert.ok(!JSON.stringify(journal).includes('fictional_'));
      await assert.rejects(db.query('update client_private.card_records set fictional_number=$1 where id=$2',['4242424242429876',created.id]),/fictional_card_pair/);
      const actor='a0000000-0000-4000-8000-000000000001';await db.query("insert into client_private.staff(admin_subject,role) values($1,'owner')",[actor]);
      await as(A,'aal2','service_role');const admin=(await db.query<{v:any}>('select public.client_admin_snapshot($1) v',[actor])).rows[0].v;assert.equal(admin.cards.find((c:any)=>c.id===created.id).fictional_cvv,'987');
      await assert.rejects(db.query('select public.client_admin_snapshot($1) v',[A]),/portal_staff_denied/);
      await assert.rejects(fictional(),/permission denied/);
      await as(A,'aal2','anon');await assert.rejects(fictional(),/permission denied/);
      await as(B,'aal1');await assert.rejects(fictional(),/portal_mfa_required/);
    });
    await t.test('limites, isolation des autres clients et registres financiers inchangés', async () => {
      await as(); for (let index = 1; index < 5; index++) await call({ ...metadata, last4: String(1000 + index) });
      await assert.rejects(call({ ...metadata, last4: '9999' }), /portal_rate_limit/);
      await db.exec('reset role');
      await db.exec("insert into client_private.card_records(user_id,cardholder,issuer,mode,last4,expiry_month,expiry_year,currency) select '" + A + "','Client','Émetteur admin','internal_record',lpad(n::text,4,'0'),'12','2029','EUR' from generate_series(1,5) n");
      await as(); await assert.rejects(call({ ...metadata, last4: '8888' }), /portal_card_limit/);
      await db.exec('reset role');
      assert.equal((await db.query('select * from client_private.ledger_entries')).rows.length, 0);
      assert.equal((await db.query('select * from client_private.operations')).rows.length, 0);
      assert.equal((await db.query('select * from client_private.transactions')).rows.length, 0);
      assert.equal((await db.query('select * from client_private.card_records where user_id=$1', [B])).rows.length, 1);
      assert.equal((await db.query('select * from client_private.card_records where id=$1', [firstId])).rows.length, 1);
      await db.exec(verificationSql('client'));
    });
  } finally { await db.close(); }
});

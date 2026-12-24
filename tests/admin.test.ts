import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import test from 'node:test';
import { isAllowedAdmin, normalizeEmail, parseAllowedEmails, validSiteUrl } from '../lib/admin/security';
import { ADMIN_CONFIG, getAdminSection } from '../lib/admin/config';
const exec = promisify(execFile);

test('autorisation par email confirmé et liste exacte uniquement', () => {
  const allowed = parseAllowedEmails(' Owner@Example.com,owner@example.com,invalid, *@example.com ');
  assert.deepEqual(allowed, ['owner@example.com']);
  assert.equal(normalizeEmail(' OWNER@Example.com '), 'owner@example.com');
  assert.ok(isAllowedAdmin({ email: 'OWNER@example.com', email_confirmed_at: '2026-01-01' }, allowed));
  for (const user of [null, {}, { email: 'owner@example.com' }, { email: 'other@example.com', email_confirmed_at: '2026-01-01' }]) assert.equal(isAllowedAdmin(user, allowed), false);
});

test('origine canonique : pas de redirection ouverte ni HTTP en production', () => {
  assert.equal(validSiteUrl('https://example.com/'), 'https://example.com');
  for (const value of ['http://example.com', 'https://example.com/path', 'https://user:pass@example.com', '//example.com', 'https://example.com?next=evil', 'javascript:alert(1)']) assert.equal(validSiteUrl(value), null);
  assert.equal(validSiteUrl('http://localhost:3000', false), 'http://localhost:3000');
  assert.equal(validSiteUrl('http://localhost:3000', true), null);
});

test('les rubriques sont réutilisables et ne rendent pas les faux chemins valides', () => {
  assert.equal(ADMIN_CONFIG.navigation.length, 18);
  assert.equal(new Set(ADMIN_CONFIG.navigation.map(item => item.slug)).size, 18);
  assert.equal(getAdminSection('candidatures')?.label, 'Demandes publiques');
  assert.equal(getAdminSection('clients')?.label, 'Clients');
  assert.equal(getAdminSection('../parametres'), undefined);
  assert.equal(getAdminSection('auth/retour'), undefined);
});

test('configuration verrouillée par défaut et cookies protégés, clés élevées refusées', async () => {
  const code = `
    const mod = await import('./lib/admin/auth-config.ts');
    const m = mod.default || mod;
    for (const name of Object.keys(process.env)) if (name.startsWith('ADMIN_')) delete process.env[name];
    const missing = m.getAdminAuthConfig();
    Object.assign(process.env, { ADMIN_SUPABASE_URL:'https://fixture.supabase.co', ADMIN_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_0123456789fixture', ADMIN_SITE_URL:'https://example.com', ADMIN_ALLOWED_EMAILS:'contact@helvetiaflow.com' });
    const config = m.getAdminAuthConfig();
    const cookie = m.adminCookieWriteOptions(config, { maxAge:0, httpOnly:false, secure:false, path:'/' });
    process.env.ADMIN_SUPABASE_PUBLISHABLE_KEY='sb_secret_not_a_real_key';
    const elevated = m.getAdminAuthConfig();
    console.log(JSON.stringify({missing,configured:!!config,cookie,elevated}));
  `;
  const { stdout } = await exec(process.execPath, ['--conditions=react-server', '--import', 'tsx', '--input-type=module', '-e', code]);
  const result = JSON.parse(stdout);
  assert.equal(result.missing, null); assert.equal(result.configured, true); assert.equal(result.elevated, null);
  assert.equal(result.cookie.httpOnly, true); assert.equal(result.cookie.secure, true); assert.equal(result.cookie.sameSite, 'lax'); assert.equal(result.cookie.path, '/admin'); assert.equal(result.cookie.maxAge, 0);
});

test('layouts, accès aux données et mutations sensibles ont leurs gardes serveur', () => {
  for (const path of ['app/admin/(protected)/layout.tsx', 'lib/admin/adapter.ts', 'app/admin/(public)/reinitialisation/page.tsx']) assert.match(readFileSync(path, 'utf8'), /await requireAdmin\(\)/);
  assert.match(readFileSync('lib/admin/auth.ts', 'utf8'), /auth\.getUser\(\)/);
  const actions = readFileSync('lib/admin/actions.ts', 'utf8');
  assert.match(actions, /isAllowedAdmin\(data.user, config.allowedEmails\)/);
  assert.match(actions, /await requireAdmin\(\)/);
  assert.doesNotMatch(actions, /console\.|localStorage|service_role/);
  const callback = readFileSync('app/admin/auth/retour/route.ts', 'utf8');
  assert.match(callback, /exchangeCodeForSession/); assert.match(callback, /isAllowedAdmin/); assert.doesNotMatch(callback, /searchParams.get\('next'\)/);
});

test('pas de collecte publique, publication simulée ou fuite de réglages serveur', () => {
  const adapter = readFileSync('lib/admin/adapter.ts', 'utf8');
  assert.match(adapter, /requests: \{ connected: false, count: null \}/);
  assert.match(adapter, /publishingEnabled: false/);
  const application = readFileSync('components/ApplicationForm.tsx', 'utf8');
  assert.doesNotMatch(application, /supabase|localStorage|sessionStorage/);
  assert.match(application, /fetch\('\/api\/applications'/);
  assert.match(readFileSync('app/api/applications/route.ts', 'utf8'), /validTurnstile/);
  assert.match(readFileSync('supabase/client-migrations/202612160002_public_applications.sql', 'utf8'), /client_application_submit/);
  for (const path of ['components/admin/AdminShell.tsx', 'components/admin/AdminAuthForm.tsx', 'components/admin/AdminSettings.tsx']) assert.doesNotMatch(readFileSync(path, 'utf8'), /process.env|localStorage|sessionStorage|ADMIN_ALLOWED_EMAILS|PUBLISHABLE_KEY/);
});

test('en-têtes du proxy, cookies et indexation réservés à l’administration', () => {
  const proxy = readFileSync('proxy.ts', 'utf8');
  for (const value of ['private, no-store', 'noindex, nofollow', 'no-referrer', 'contentSecurityPolicy', "'/((?!_next/|favicon.ico|media/|fonts/).*)'"]) assert.ok(proxy.includes(value));
  assert.match(readFileSync('app/admin/layout.tsx', 'utf8'), /force-dynamic/);
  assert.match(readFileSync('.gitignore', 'utf8'), /\.env\*/);
});

test('les écritures gardent les noms propres des cookies PKCE et des fragments', () => {
  const config = readFileSync('lib/admin/auth-config.ts', 'utf8');
  assert.match(config, /name: _storageName, \.\.\.writeOptions/);
  assert.match(config, /return writeOptions/);
  assert.match(readFileSync('lib/admin/actions.ts', 'utf8'), /adminCookieWriteOptions\(config, \{ maxAge: 0 \}\)/);
});

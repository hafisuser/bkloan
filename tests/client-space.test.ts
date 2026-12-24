import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { isConfirmedClient, validClientCredentials } from '../lib/client/security';

test('le bouton À propos ouvre toujours le portail', () => {
  const about = readFileSync('components/AboutUs.tsx', 'utf8');
  assert.match(about, /<Link href="\/espace-client" aria-label=\{tr\("Espace client"\)\}/);
  assert.match(about, /ESPACE CLIENT/);
});

test('landing verticale, cartes adaptées et même footer avec liens vers l’accueil', () => {
  const page = readFileSync('app/espace-client/page.tsx', 'utf8');
  assert.match(page, /<PortalLanding/);
  assert.match(page, /<Footer homeLinks/);
  assert.match(page, /index: false/);
  const landing = readFileSync('components/portal/PortalLanding.tsx', 'utf8');
  assert.doesNotMatch(landing, /addEventListener\(['"]wheel|onWheel|scrollTo\(|translateX\(|clipPath|fonts.googleapis/);
  assert.match(landing, /style=\{scrollLinked \? \{ y, opacity \}/);
  assert.match(readFileSync('lib/portal-motion.ts', 'utf8'), /prefers-reduced-motion/);
  assert.match(landing, /onFocusCapture/);
  for (const file of ['portal-europe.jpg', 'portal-finance.jpg']) assert.ok(statSync(`public/media/${file}`).size < 500_000);
});

test('le choix de l’accès n’attribue aucun rôle ni autorisation serveur', () => {
  const panel = readFileSync('components/portal/PortalAuthPanel.tsx', 'utf8');
  assert.match(panel, /<AdminAuthForm/); assert.match(panel, /<ClientAuthForm/);
  const actions = readFileSync('lib/client/actions.ts', 'utf8');
  assert.doesNotMatch(actions, /createAdminAuthClient|ADMIN_ALLOWED_EMAILS|user_metadata|app_metadata|service_role/);
  assert.match(readFileSync('lib/client/auth-config.ts', 'utf8'), /url === validSiteUrl\(database.adminUrl/);
});

test('les comptes clients nécessitent une confirmation et les mots de passe sont contrôlés', () => {
  assert.equal(isConfirmedClient(null), false);
  assert.equal(isConfirmedClient({ email: 'client@example.com' }), false);
  assert.equal(isConfirmedClient({ email: 'client@example.com', email_confirmed_at: '2026-01-01' }), true);
  assert.equal(validClientCredentials('client@example.com', 'long-client-password'), true);
  assert.equal(validClientCredentials('not-email', 'long-client-password'), false);
  assert.equal(validClientCredentials('client@example.com', 'short'), false);
});

test('inscription OTP protégée côté serveur, données financières publiques non collectées', () => {
  const actions = readFileSync('lib/client/actions.ts', 'utf8');
  for (const expression of [/config.signupEnabled/, /if \(!captchaToken\)/, /clientRegistrationPolicyReady/, /data.session/, /confirmation/, /acknowledgement/]) assert.match(actions, expression);
  assert.match(actions, /signUp\(\{ email, password, options: \{ emailRedirectTo:.*captchaToken/);
  assert.match(actions, /verifyOtp\(\{ email, token, type: 'signup'/);
  assert.match(actions, /resend\(\{ type: 'signup', email/);
  assert.ok(actions.includes('!/^\\d{8}$/.test(token)'));
  assert.match(actions, /signInWithPassword\(.*options: \{ captchaToken \}/);
  assert.match(actions, /resetPasswordForEmail\(.*captchaToken/);
  assert.match(readFileSync('lib/client/auth-config.ts', 'utf8'), /settings.mailer_autoconfirm === false/);
  const otp = readFileSync('components/portal/ClientAuthForm.tsx', 'utf8');
  assert.match(otp, /autoComplete="one-time-code"/);
  assert.match(otp, /Renvoyer un code/);
  const application=readFileSync('components/ApplicationForm.tsx','utf8');assert.doesNotMatch(application,/createClientAuthClient|supabase|localStorage|sessionStorage/);assert.match(application,/fetch\('\/api\/applications'/);assert.match(readFileSync('app/api/applications/route.ts','utf8'),/validTurnstile/);
});

test('les routes privées client sont gardées, callback sans redirection libre', () => {
  for (const route of ['compte', 'reinitialisation']) assert.match(readFileSync(`app/espace-client/${route}/page.tsx`, 'utf8'), /await requireClient\(\)/);
  assert.match(readFileSync('lib/client/auth.ts', 'utf8'), /auth.getUser\(\)/);
  const callback = readFileSync('app/espace-client/auth/retour/route.ts', 'utf8');
  assert.match(callback, /isConfirmedClient/);
  assert.doesNotMatch(callback, /searchParams.get\('next'\)/);
  const config = readFileSync('lib/client/auth-config.ts', 'utf8');
  assert.match(config, /path: '\/espace-client', httpOnly: true/);
  assert.match(config, /maxAge: Math.min/);
  for (const area of ['admin', 'client']) {
    assert.match(readFileSync(`lib/${area}/auth-config.ts`, 'utf8'), /name: _storageName, \.\.\.writeOptions/);
    assert.match(readFileSync(`lib/${area}/actions.ts`, 'utf8'), /CookieWriteOptions\(config, \{ maxAge: 0 \}\)/);
  }
});

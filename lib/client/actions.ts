'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { normalizeEmail } from '../admin/security';
import { createClientAuthClient, requireClient } from './auth';
import { clientCookieWriteOptions, clientRegistrationPolicyReady, getClientAuthConfig } from './auth-config';
import { isConfirmedClient, safeCaptchaToken, validClientCredentials } from './security';
export interface ClientActionState { error?: string; success?: string; otpEmail?: string; }
const unavailable = 'Le service de connexion client n’est pas encore configuré.';

export async function signInClient(_previous: ClientActionState, form: FormData): Promise<ClientActionState> {
  const config = getClientAuthConfig(); const client = await createClientAuthClient();
  if (!config || !client) return { error: unavailable };
  const email = normalizeEmail(String(form.get('email') || ''));
  const password = String(form.get('password') || '');
  const captchaToken = safeCaptchaToken(form.get('captchaToken'));
  const generic = 'Connexion impossible. Vérifiez votre email, sa confirmation et votre mot de passe, ou réessayez plus tard.';
  if (!email || email.length > 254 || !password || password.length > 1024 || (config.captchaSiteKey && !captchaToken)) return { error: generic };
  // The identity provider verifies Turnstile server-side. Never consume the same
  // single-use token locally first; native CAPTCHA must be enabled at the provider.
  try {
    const { data, error } = await client.auth.signInWithPassword({ email, password, options: { captchaToken } });
    if (error || !isConfirmedClient(data.user)) {
      if (data.session) await client.auth.signOut({ scope: 'local' });
      return { error: generic };
    }
  } catch { return { error: generic }; }
  redirect('/espace-client/compte');
}

export async function registerClient(_previous: ClientActionState, form: FormData): Promise<ClientActionState> {
  const config = getClientAuthConfig();
  if (!config || !config.signupEnabled) return { error: 'L’inscription publique n’est pas encore activée.' };
  const email = normalizeEmail(String(form.get('email') || ''));
  const password = String(form.get('password') || '');
  const captchaToken = safeCaptchaToken(form.get('captchaToken'));
  const fullName=String(form.get('full_name')||'').trim();const country=String(form.get('country')||'FR');
  if(fullName.length<2||fullName.length>150||!['LV','FR','ES','DE','IT','BE','CH'].includes(country))return {error:'Renseignez le nom et choisissez un format de référence interne autorisé.'};
  if (!validClientCredentials(email, password) || password !== form.get('confirmation')) return { error: 'Indiquez un email valide, un mot de passe de 12 à 128 caractères et une confirmation identique.' };
  if (form.get('acknowledgement') !== 'on') return { error: 'Veuillez confirmer avoir compris la portée de ce compte d’accès.' };
  if (!captchaToken) return { error: 'Veuillez terminer la vérification anti-robot.' };
  if (!await clientRegistrationPolicyReady(config)) return { error: 'L’inscription est indisponible : la confirmation email et les paramètres du service doivent être validés par le propriétaire.' };
  const client = await createClientAuthClient();
  try {
    const { data, error } = await client!.auth.signUp({ email, password, options: { emailRedirectTo: `${config.siteUrl}/espace-client/auth/retour`, captchaToken, data:{full_name:fullName,country} } });
    if (data.session) { await client!.auth.signOut({ scope: 'local' }); return { error: 'La confirmation email obligatoire n’est pas appliquée. Contactez le propriétaire du site.' }; }
    if (error) return { error: 'Impossible de traiter cette inscription. Réessayez plus tard ou utilisez la récupération de mot de passe si vous disposez déjà d’un compte.' };
  } catch { return { error: 'Le service d’inscription est momentanément indisponible.' }; }
  return { success: 'Si cette adresse peut être inscrite, un code de confirmation sera envoyé. Saisissez-le pour valider votre adresse. Aucun droit administrateur n’est créé.', otpEmail: email };
}

export async function verifyClientSignupOtp(_previous: ClientActionState, form: FormData): Promise<ClientActionState> {
  const config = getClientAuthConfig();
  const client = await createClientAuthClient();
  if (!config || !config.signupEnabled || !client) return { error: 'La vérification d’inscription n’est pas disponible.' };
  const email = normalizeEmail(String(form.get('email') || ''));
  const token = String(form.get('token') || '').trim();
  const captchaToken = safeCaptchaToken(form.get('captchaToken'));
  const generic = 'Code invalide ou expiré. Vérifiez les 8 chiffres reçus, puis réessayez ou demandez un nouveau code.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !/^\d{8}$/.test(token) || !captchaToken) return { error: generic, otpEmail: email };
  if (!await clientRegistrationPolicyReady(config)) return { error: 'La confirmation email obligatoire n’est pas disponible pour le moment.', otpEmail: email };
  try {
    const { data, error } = await client.auth.verifyOtp({ email, token, type: 'signup', options: { captchaToken } });
    const confirmed = !error && isConfirmedClient(data.user);
    if (data.session) await client.auth.signOut({ scope: 'local' });
    if (!confirmed) return { error: generic, otpEmail: email };
  } catch { return { error: generic, otpEmail: email }; }
  redirect('/espace-client?confirmation=confirmed#connexion');
}

export async function resendClientSignupOtp(_previous: ClientActionState, form: FormData): Promise<ClientActionState> {
  const config = getClientAuthConfig();
  const email = normalizeEmail(String(form.get('email') || ''));
  const captchaToken = safeCaptchaToken(form.get('captchaToken'));
  const generic = 'Si l’inscription peut être confirmée, un nouveau code sera envoyé.';
  if (!config || !config.signupEnabled || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !captchaToken) return { success: generic, otpEmail: email };
  if (!await clientRegistrationPolicyReady(config)) return { success: generic, otpEmail: email };
  try {
    const client = await createClientAuthClient();
    await client?.auth.resend({ type: 'signup', email, options: { captchaToken } });
  } catch { /* Same response for unknown addresses, provider errors and success. */ }
  return { success: generic, otpEmail: email };
}

export async function requestClientRecovery(_previous: ClientActionState, form: FormData): Promise<ClientActionState> {
  const config = getClientAuthConfig(); const client = await createClientAuthClient();
  if (!config || !client) return { error: unavailable };
  const email = normalizeEmail(String(form.get('email') || ''));
  const captchaToken = safeCaptchaToken(form.get('captchaToken'));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || (config.captchaSiteKey && !captchaToken)) return { error: 'Renseignez un email valide et terminez la vérification anti-robot si elle est affichée.' };
  try { await client.auth.resetPasswordForEmail(email, { redirectTo: `${config.siteUrl}/espace-client/auth/retour?flow=recovery`, captchaToken }); } catch { /* Deliberately generic. */ }
  return { success: 'Si cette adresse possède un compte et si l’envoi est disponible, un lien de récupération vous sera envoyé. Ouvrez-le dans ce même navigateur.' };
}

export async function signOutClient() {
  const config = getClientAuthConfig();
  try { await (await createClientAuthClient())?.auth.signOut({ scope: 'local' }); } catch { /* Clear the scoped browser session even during provider failure. */ }
  if (config) { const jar = await cookies(); for (const cookie of jar.getAll()) if (cookie.name === config.cookieName || cookie.name.startsWith(`${config.cookieName}.`) || cookie.name.startsWith(`${config.cookieName}-`)) jar.set(cookie.name, '', clientCookieWriteOptions(config, { maxAge: 0 })); }
  redirect('/espace-client#connexion');
}

export async function updateClientPassword(_previous: ClientActionState, form: FormData): Promise<ClientActionState> {
  await requireClient();
  const password = String(form.get('password') || '');
  if (password.length < 12 || password.length > 128 || password !== form.get('confirmation')) return { error: 'Choisissez un mot de passe de 12 à 128 caractères et une confirmation identique.' };
  const client = await createClientAuthClient();
  try {
    const { data: assurance, error: assuranceError } = await client!.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError || (assurance?.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2')) return { error: 'Validez votre second facteur dans la rubrique Sécurité avant de modifier le mot de passe.' };
    const { error } = await client!.auth.updateUser({ password });
    if (error) return { error: 'Modification impossible. Le lien ou la politique du mot de passe doit être vérifié.' };
    await client!.auth.signOut({ scope: 'global' });
  } catch { return { error: 'Le service est momentanément indisponible.' }; }
  redirect('/espace-client?password=updated#connexion');
}

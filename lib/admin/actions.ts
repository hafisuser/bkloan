'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createAdminAuthClient, requireAdmin } from './auth';
import { adminCookieWriteOptions, getAdminAuthConfig } from './auth-config';
import { isAllowedAdmin, normalizeEmail } from './security';

export interface AdminActionState { error?: string; success?: string; }
const genericLoginError = 'Connexion impossible. Vérifiez vos identifiants et votre autorisation, ou réessayez plus tard.';

export async function signInAdmin(_previous: AdminActionState, form: FormData): Promise<AdminActionState> {
  const config = getAdminAuthConfig();
  const client = await createAdminAuthClient();
  if (!client || !config) return { error: 'L’accès administrateur n’est pas encore configuré.' };
  const email = normalizeEmail(String(form.get('email') || ''));
  const password = String(form.get('password') || '');
  if (email.length > 254 || password.length > 1024 || !email || !password) return { error: genericLoginError };
  try {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !isAllowedAdmin(data.user, config.allowedEmails)) {
      if (data.session) await client.auth.signOut({ scope: 'local' });
      return { error: genericLoginError };
    }
  } catch { return { error: genericLoginError }; }
  redirect('/admin');
}

export async function signOutAdmin() {
  const config = getAdminAuthConfig();
  try { const client = await createAdminAuthClient(); await client?.auth.signOut({ scope: 'local' }); } catch { /* Clear browser session even if provider is unreachable. */ }
  if (config) {
    const jar = await cookies();
    for (const cookie of jar.getAll()) if (cookie.name === config.cookieName || cookie.name.startsWith(`${config.cookieName}.`) || cookie.name.startsWith(`${config.cookieName}-`)) {
      jar.set(cookie.name, '', adminCookieWriteOptions(config, { maxAge: 0 }));
    }
  }
  redirect('/admin/connexion');
}

export async function requestAdminRecovery(_previous: AdminActionState, form: FormData): Promise<AdminActionState> {
  const config = getAdminAuthConfig();
  const client = await createAdminAuthClient();
  if (!config || !client) return { error: 'La récupération du compte n’est pas encore configurée.' };
  const email = normalizeEmail(String(form.get('email') || ''));
  if (email.length <= 254 && config.allowedEmails.includes(email)) {
    try { await client.auth.resetPasswordForEmail(email, { redirectTo: `${config.siteUrl}/admin/auth/retour` }); } catch { /* Generic response prevents disclosing whether an account exists. */ }
  }
  return { success: 'Si cette adresse correspond à un compte autorisé et si l’envoi est disponible, un lien de récupération vous sera envoyé. Consultez aussi vos courriers indésirables. Utilisez le lien dans ce même navigateur.' };
}

export async function updateAdminPassword(_previous: AdminActionState, form: FormData): Promise<AdminActionState> {
  await requireAdmin();
  const client = await createAdminAuthClient();
  const password = String(form.get('password') || '');
  if (password.length < 12 || password.length > 128 || password !== form.get('confirmation')) return { error: 'Choisissez un mot de passe de 12 à 128 caractères et une confirmation identique.' };
  if (!client) return { error: 'Le service d’identité est indisponible. Réessayez plus tard.' };
  try {
    const { data: assurance, error: assuranceError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    // Password changes remain aal2-gated, independently of the client-management bridge.
    if (assuranceError || assurance?.currentLevel !== 'aal2') return { error: 'Validez votre second facteur dans Sécurité avant de modifier le mot de passe administrateur. En cas de perte du facteur, utilisez la récupération contrôlée du fournisseur.' };
    const { error } = await client.auth.updateUser({ password });
    if (error) return { error: 'Modification impossible. Le lien a peut-être expiré ou la politique du fournisseur exige un autre mot de passe.' };
    const { error: revocationError } = await client.auth.signOut({ scope: 'global' });
    if (revocationError) return { error: 'Le mot de passe a été modifié, mais la révocation des autres sessions n’est pas confirmée. Ne recommencez pas la modification ; contactez le responsable pour vérifier les sessions chez le fournisseur.' };
  } catch { return { error: 'Le service d’identité est indisponible. Vérifiez le résultat et les sessions avant de réessayer.' }; }
  redirect('/admin/connexion?password=updated');
}

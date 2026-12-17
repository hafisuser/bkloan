'use client';
import { useI18n } from '@/components/i18n/LanguageProvider';
import {LockKeyhole} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import AdminAuthForm from '@/components/admin/AdminAuthForm';
import ClientAuthForm from './ClientAuthForm';
export interface PortalAuthSettings { adminConfigured: boolean; clientConfigured: boolean; signupEnabled: boolean; captchaSiteKey: string; }
export default function PortalAuthPanel({ settings, notice }: { settings: PortalAuthSettings; notice?: 'invalid' | 'updated' | 'confirmed' }) {
 const { t: tr } = useI18n();
  const [access, setAccess] = useState<'client' | 'admin'>('client');
  const configured = access === 'client' ? settings.clientConfigured : settings.adminConfigured;
  return <section id="connexion" aria-labelledby="portal-login-title" className="portal-auth relative scroll-mt-6 rounded-[20px] bg-white p-5 shadow-[0_18px_70px_-25px_rgba(20,20,28,0.2)] sm:p-7">
    <div className="hf-auth-welcome"><span className="hf-auth-icon"><LockKeyhole size={22} strokeWidth={1.5} aria-hidden="true"/></span><p className="portal-label">{tr("BIENVENUE CHEZ HELVETIAFLOW")}</p></div>
    <h2 id="portal-login-title" className="mb-2 text-[27px] font-medium leading-tight tracking-[-0.035em]">{tr("Heureux de vous retrouver.")}</h2><p className="mb-6 text-xs leading-relaxed text-[#74777F]">{tr("Un point d’entrée. Deux espaces. Des accès distincts.")}</p>
    <div className="mb-6 grid grid-cols-2 rounded-xl bg-[#F1F2F5] p-1" role="group" aria-label={tr("Type d’accès")}><button type="button" onClick={() => setAccess('client')} aria-pressed={access === 'client'} className={`rounded-lg px-3 py-3 text-xs font-medium ${access === 'client' ? 'bg-white text-[#9D3A08] shadow-sm' : 'text-[#71747B]'}`}>{tr("Espace client")}</button><button type="button" onClick={() => setAccess('admin')} aria-pressed={access === 'admin'} className={`rounded-lg px-3 py-3 text-xs font-medium ${access === 'admin' ? 'bg-white text-[#9D3A08] shadow-sm' : 'text-[#71747B]'}`}>{tr("Administration")}</button></div>
    {notice === 'invalid' && <p role="alert" className="mb-4 rounded-lg bg-orange-50 p-3 text-xs text-[#924A16]">{tr("Le lien est invalide ou expiré. Recommencez depuis ce navigateur.")}</p>}
    {notice === 'updated' && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-xs text-green-800">{tr("Mot de passe modifié. Vous pouvez vous reconnecter.")}</p>}
    {notice === 'confirmed' && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-xs text-green-800">{tr("Adresse email confirmée. L’activation du compte reste soumise à une vérification manuelle.")}</p>}
    {!configured && <p role="status" className="mb-5 rounded-lg border border-orange-100 bg-orange-50 p-3 text-xs leading-relaxed text-[#924A16]">{tr(access === 'client' ? 'Connexion client à activer : le service d’identité n’est pas encore raccordé.' : 'Administration verrouillée : le service d’identité et les comptes autorisés ne sont pas encore configurés.')}</p>}
    <div key={access} className="portal-auth-view">{tr(access === 'client' ? <ClientAuthForm configured={settings.clientConfigured} signupEnabled={settings.signupEnabled} captchaSiteKey={settings.captchaSiteKey} /> : <AdminAuthForm configured={settings.adminConfigured} mode="login" />)}</div>
    {access === 'client' && <Link href="/espace-client/demo" className="mt-5 block rounded-lg border border-black/10 p-3 text-center text-xs underline underline-offset-4">{tr("Explorer la démonstration de l’espace client ↗")}</Link>}
    <p className="mt-5 border-t border-black/5 pt-4 text-[10px] leading-relaxed text-[#8A8D94]">{tr("Le choix d’un espace n’accorde aucun droit administrateur. Ne communiquez jamais vos codes de sécurité bancaires.")}</p>
  </section>;
}

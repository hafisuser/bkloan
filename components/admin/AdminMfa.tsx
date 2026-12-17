'use client';
import { useI18n } from '@/components/i18n/LanguageProvider';
import Link from 'next/link';
import { useActionState } from 'react';
import { enrollAdminTotp, verifyAdminTotp, type MfaState } from '@/lib/admin/mfa-actions';
export default function AdminMfa({ verifiedFactor, assurance }: { verifiedFactor?: string; assurance: string }) {
 const { t: tr } = useI18n();
  const [enrollment, enroll, enrolling] = useActionState<MfaState, FormData>(enrollAdminTotp, {});
  const [verification, verify, verifying] = useActionState<MfaState, FormData>(verifyAdminTotp, {});
  const factor = enrollment.factorId || verifiedFactor;
  return <div className="max-w-xl space-y-6 rounded-2xl border border-black/5 bg-white p-6 sm:p-8">
    <h1 className="text-3xl font-semibold tracking-tight">{tr("Sécurité · Double facteur")}</h1>
    <p className="text-sm leading-relaxed text-[#747B87]">{tr("Le pont de gestion des clients accepte le mot de passe seul. Le registre interne du groupe et la modification du mot de passe exigent TOTP. Aucun secret n’est à transmettre à l’équipe de développement.")}</p>
    <p className="rounded-xl bg-[#F5F6F8] p-4 text-sm">{tr("Niveau de session : ")}<strong>{tr(verification.success ? 'aal2' : assurance)}</strong></p>
    {!factor && <form action={enroll}><button disabled={enrolling} className="hf-primary-action rounded-xl bg-[#FD640F] px-5 py-3 text-sm font-semibold disabled:opacity-40">{tr(enrolling ? 'Préparation…' : 'Activer mon application d’authentification')}</button></form>}
    {enrollment.qr && <div className="space-y-3"><p className="text-sm">{tr("Scannez ce QR avec votre application d’authentification, puis confirmez le code. Il contient un secret personnel : ne le partagez pas.")}</p>{/* Provider-generated QR used as an image, never executed as inline SVG. */}<img src={enrollment.qr} alt={tr("QR personnel d’activation TOTP")} width={220} height={220} className="max-w-full rounded-xl border" /></div>}
    {enrollment.error && <p role="alert" className="text-sm text-red-800">{tr(enrollment.error)}</p>}
    {factor && !verification.success && <form action={verify} className="space-y-4"><input name="factor_id" type="hidden" value={factor} /><label className="block text-sm font-medium">{tr("Code de votre application")}<input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} className="mt-2 block w-full rounded-xl border p-3 text-lg tracking-[0.3em]" /></label><button disabled={verifying} className="hf-primary-action rounded-xl bg-[#1B1A1B] px-5 py-3 text-sm text-white disabled:opacity-40">{tr(verifying ? 'Vérification…' : 'Confirmer le second facteur')}</button></form>}
    {verification.error && <p role="alert" className="text-sm text-red-800">{tr(verification.error)}</p>}
    {verification.success && <p role="status" className="rounded-xl bg-green-50 p-4 text-sm text-green-800">{tr(verification.success)}{tr(" Vous pouvez retourner au tableau de bord.")}</p>}
    <Link href="/admin/reinitialisation" className="block text-sm underline underline-offset-4">{tr("Modifier mon mot de passe après vérification du second facteur")}</Link>
    <p className="text-xs leading-relaxed text-[#8B919B]">{tr("Pour modifier le mot de passe, validez le second facteur. En cas de perte, utilisez la procédure de récupération contrôlée du fournisseur d’identité.")}</p>
  </div>;
}

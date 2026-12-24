'use client';
import { useI18n } from '@/components/i18n/LanguageProvider';

import Link from 'next/link';
import { BRAND } from '@/lib/brand';
import { BrandContact, BrandWordmark } from './BrandIdentity';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { APPLICATION_GROUPS, CERTIFICATION, CREDIT_NOTICE, EXPERTISES, applicationSections, creditRows, localDate, validateApplication, type ApplicationValues } from '@/lib/application';
import TurnstileField from '@/components/portal/TurnstileField';
import { calculateLoan, CURRENCIES, MAX_AMOUNT, MAX_REPAYMENT_MONTHS, MIN_AMOUNT, type Currency } from '@/lib/loan';
import { useLoanClientReady } from '@/lib/use-reduced-motion';

const initialValues: ApplicationValues = { expertise: 'Prêt', amount: '25000', repaymentMonths: '60', currency: 'EUR', income: '0', otherIncome: '0', expenses: '0' };
const inputClass = 'w-full min-w-0 rounded-lg border border-black/15 bg-white px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-[#FD640F]';
const actionClass = 'inline-flex justify-center items-center rounded-lg bg-[#1B1A1B] text-white px-6 py-3 font-medium hover:bg-[#FD640F] transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FD640F]';

export default function ApplicationForm() {
 const { t: tr, locale } = useI18n();
  const [values, setValues] = useState<ApplicationValues>(initialValues);
  const [certified, setCertified] = useState(false);
  const [submissionConsent, setSubmissionConsent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaRevision, setCaptchaRevision] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [today, setToday] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const errorSummary = useRef<HTMLDivElement>(null);
  const pendingSubmissionId = useRef('');
  const applicationCaptchaKey = process.env.NEXT_PUBLIC_APPLICATION_TURNSTILE_SITE_KEY || '';
  const onCaptchaToken = useCallback((token: string) => setCaptchaToken(token), []);
  const ready = useLoanClientReady();
  useEffect(() => { const date = localDate(); setToday(date); setValues(previous => ({ ...previous, date })); }, []);
  useEffect(() => {
    if (preview) heading.current?.focus();
  }, [preview]);
  useEffect(() => {
    if (Object.keys(errors).length) errorSummary.current?.focus();
  }, [errors]);
  useEffect(() => {
    const dirty = Object.keys(values).some(key => key !== 'date' && values[key] !== (initialValues[key] || '')) || certified;
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [values, certified]);
  function change(key: string, value: string) {
    setValues(previous => ({ ...previous, [key]: value }));
    pendingSubmissionId.current = '';
    setMessage('');
  }
  let simulation = null;
  let creditError = '';
  try { simulation = calculateLoan({ amount: Number(values.amount), repaymentMonths: Number(values.repaymentMonths), currency: values.currency as Currency }); }
  catch (error) { creditError = (error as Error).message; }
  function showPreview(event: FormEvent) {
    event.preventDefault();
    const nextErrors = validateApplication(values, certified);
    setErrors(nextErrors);
    if (!Object.keys(nextErrors).length) { setPreview(true); setMessage(''); window.scrollTo({ top: 0, behavior: 'instant' }); }
  }
  async function download() {
    if (busy || !preview || Object.keys(validateApplication(values, certified)).length) return;
    setBusy(true); setMessage('Création du PDF dans votre navigateur…');
    try {
      const [{ buildApplicationPdf }, { loadPdfFonts }] = await Promise.all([import('@/lib/application-pdf'), import('@/lib/loan-pdf')]);
      const pdf = buildApplicationPdf(values, await loadPdfFonts(), locale);
      pdf.save(BRAND.downloads.application);
      setMessage('PDF préparé. Retrouvez-le dans vos téléchargements. Aucun envoi n’a été effectué.');
    } catch { setMessage('Le PDF n’a pas pu être créé. Réessayez ou utilisez « Imprimer » puis « Enregistrer au format PDF ».'); }
    finally { setBusy(false); }
  }
  async function sendToAdmin() {
    if (busy || !preview || submitted) return;
    const nextErrors = validateApplication(values, certified);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) { setMessage('Corrigez les champs signalés avant l’envoi.'); return; }
    if (!submissionConsent) { setMessage('Confirmez séparément la transmission de toutes les informations pour continuer.'); return; }
    if (!applicationCaptchaKey) { setMessage('L’envoi sécurisé n’est pas encore activé. Vous pouvez télécharger le PDF sans transmettre le dossier.'); return; }
    if (!captchaToken) { setMessage('Terminez ou relancez la vérification anti-robot avant l’envoi.'); return; }
    setBusy(true); setMessage('Transmission sécurisée en cours…');
    if (!pendingSubmissionId.current) pendingSubmissionId.current = crypto.randomUUID();
    try {
      const response = await fetch('/api/applications', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: pendingSubmissionId.current, values, certified, consent: submissionConsent, turnstileToken: captchaToken }) });
      const result = await response.json().catch(() => ({}));
      setCaptchaToken(''); setCaptchaRevision(value => value + 1);
      if (response.ok && result.ok === true) {
        pendingSubmissionId.current = ''; setSubmitted(true); setPreview(false); setValues({ ...initialValues, date: localDate() }); setCertified(false); setSubmissionConsent(false); setCaptchaToken('');
        setMessage('Demande envoyée à l’admin. Elle a été enregistrée dans l’espace protégé. Vous pouvez maintenant fermer cet onglet.');
      } else if (result.error === 'rate_limited') setMessage('Trop de demandes récentes pour cette adresse email. Réessayez plus tard ou contactez l’admin.');
      else if (result.error === 'captcha') setMessage('La vérification a expiré ou échoué. Relancez-la puis réessayez.');
      else if (result.error === 'unavailable') setMessage('L’envoi est momentanément indisponible ou pas encore configuré. Rien n’a été confirmé comme transmis. Réessayez plus tard.');
      else if (result.error === 'conflict') { pendingSubmissionId.current = ''; setMessage('Le contenu a changé pendant une tentative. Vérifiez l’aperçu et relancez l’envoi.'); }
      else setMessage('La demande n’a pas été acceptée. Vérifiez votre saisie et réessayez.');
    } catch { setMessage('La réponse du serveur n’a pas été reçue. Vérifiez l’état avant une nouvelle tentative; votre demande n’est pas confirmée.'); }
    finally { setBusy(false); }
  }
  function reset() {
    if (!window.confirm(tr('Effacer toutes les informations de cette demande ? Cette action est irréversible.'))) return;
    pendingSubmissionId.current = ''; setValues({ ...initialValues, date: localDate() }); setCertified(false); setSubmissionConsent(false); setPreview(false); setSubmitted(false); setCaptchaToken(''); setErrors({}); setMessage('Formulaire effacé.');
  }
  return <main className="application-page min-h-screen bg-[#F7F7F7] font-sans text-[#1B1A1B]">
    <header className="application-toolbar border-b border-black/10 bg-white px-6 py-5 sm:px-12 flex flex-wrap items-center justify-between gap-4">
      <Link href="/" className="font-bebas text-4xl"><BrandWordmark /></Link>
      <Link href="/#expertises" className="underline underline-offset-4">{tr("← Retour aux expertises")}</Link>
    </header>
    <div className="mx-auto max-w-5xl px-5 py-12 sm:px-10 sm:py-16">
      <p className="application-toolbar text-sm uppercase tracking-wider text-[#BF4700]">{tr("Prêt · Investissement · Crédit-bail")}</p>
      <h1 ref={heading} tabIndex={-1} className="font-bebas text-5xl sm:text-7xl leading-none mt-4 mb-6 outline-none">{tr(submitted ? 'Demande transmise' : preview ? 'Aperçu de votre demande' : 'Faire une demande')}</h1>
      <p className="application-toolbar max-w-3xl text-black/65 leading-relaxed mb-6">{tr("Complétez votre dossier, vérifiez les informations puis téléchargez votre PDF. Ceci est une préparation de demande, pas un accord de financement.")}</p>
      <aside className="application-toolbar rounded-xl border border-orange-200 bg-orange-50 p-5 mb-8 text-sm leading-relaxed">
        <strong>{tr("Confidentialité : aucun enregistrement avant votre envoi explicite.")}</strong>{' '}{tr("Le formulaire et son aperçu restent dans cet onglet tant que vous ne choisissez pas « Envoyer à l’admin ». Cette action transmet toutes les informations saisies, y compris les champs facultatifs IBAN et sécurité sociale, au serveur sécurisé puis à l’espace admin réservé. L’admin peut utiliser votre email pour vous contacter. Pour chaque demande acceptée par le serveur, les données sont automatiquement supprimées 30 jours après sa clôture par l’admin. N’utilisez pas un appareil partagé.")}</aside>
      <nav aria-label={tr("Informations juridiques du formulaire")} className="application-toolbar mb-6 flex flex-wrap gap-4 text-sm"><Link href="/mentions-legales#donnees-personnelles" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{tr("Données personnelles (nouvel onglet)")}</Link><Link href="/conditions-utilisation" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{tr("Conditions d’utilisation (nouvel onglet)")}</Link></nav>
      <BrandContact className="mb-8 border-b border-black/10 pb-6 text-black/65" />
      {submitted ? <section className="rounded-2xl border border-green-200 bg-green-50 p-6 text-sm leading-relaxed" role="status"><h2 className="font-semibold text-lg">{tr("Demande transmise")}</h2><p className="mt-3">{tr("Votre demande a été enregistrée dans l’espace admin protégé. L’admin pourra vous contacter à l’adresse indiquée. La conservation prend fin 30 jours après la clôture par l’admin.")}</p><p className="mt-3 text-xs">{tr("Aucun email contenant vos données ni aucun PDF n’a été envoyé. Vous avez transmis les champs du formulaire uniquement.")}</p><Link href="/" className="mt-5 inline-block underline">{tr("Retour à l’accueil")}</Link></section> : !preview ? <form noValidate autoComplete="off" onSubmit={showPreview}>
        <fieldset disabled={!ready} className="min-w-0 space-y-7">
          <legend className="sr-only">{tr("Demande de financement")}</legend>
          {Object.keys(errors).length > 0 && <div ref={errorSummary} tabIndex={-1} role="alert" className="rounded-xl border border-red-700 bg-white p-5 outline-none">
            <p className="font-semibold mb-2">{tr("Veuillez corriger les champs suivants :")}</p>
            <ul className="list-disc pl-5">{Object.entries(errors).map(([key, error]) => <li key={key}><a href={`#${key}`} className="underline">{APPLICATION_GROUPS.flatMap(group => group.fields).find(field => field.key === key)?.label || ({ expertise: 'Expertise', credit: 'Informations sur le crédit', certified: 'Déclaration' }[key])} : {tr(error)}</a></li>)}</ul>
          </div>}
          <section className="rounded-2xl bg-white p-6 sm:p-8">
            <h2 className="font-bebas text-3xl mb-4">{tr("Votre projet")}</h2>
            <label htmlFor="expertise" className="block text-sm mb-2">{tr("Expertise souhaitée *")}</label>
            <select id="expertise" value={values.expertise} required onChange={event => change('expertise', event.target.value)} className={inputClass}>{EXPERTISES.map(item => <option key={item} value={item}>{tr(item)}</option>)}</select>
            <p className="text-xs text-black/60 mt-3">{tr("* Champs obligatoires. Les champs marqués « facultatif / si applicable » peuvent rester vides, notamment si vous n’exercez pas d’activité professionnelle.")}</p>
          </section>
          {APPLICATION_GROUPS.map((group, index) => <div key={group.title} className="space-y-7">
            {index === 2 && <section id="credit" tabIndex={-1} className="rounded-2xl bg-[#1B1A1B] p-6 sm:p-8 text-white">
              <h2 className="font-bebas text-3xl mb-5">{tr("Informations sur le crédit")}</h2>
              <div className="grid sm:grid-cols-3 gap-4 text-[#1B1A1B]">
                <label className="text-sm"><span className="block text-white mb-2">{tr("Montant *")}</span><input aria-describedby="credit-help credit-error" name="amount" required type="number" min={MIN_AMOUNT} max={MAX_AMOUNT} step="1" value={values.amount} onChange={event => change('amount', event.target.value)} className={inputClass} /></label>
                <label className="text-sm"><span className="block text-white mb-2">{tr("Devise *")}</span><select name="currency" value={values.currency} onChange={event => change('currency', event.target.value)} className={inputClass}>{CURRENCIES.map(currency => <option key={currency} value={currency}>{tr(currency)}</option>)}</select></label>
                <label className="text-sm"><span className="block text-white mb-2">{tr("Remboursement en mois *")}</span><input aria-describedby="credit-help credit-error" name="repaymentMonths" required type="number" min="1" max={MAX_REPAYMENT_MONTHS} step="1" value={values.repaymentMonths} onChange={event => change('repaymentMonths', event.target.value)} className={inputClass} /></label>
              </div>
              <p id="credit-help" className="text-xs text-white/70 mt-3">{tr("Montant entier à partir de 5 000 ; remboursement de 1 à 360 mois hors grâce. Taux et grâce automatiques, selon le barème du simulateur.")}</p>
              <p id="credit-error" role="status" className="text-sm mt-3 text-orange-200">{tr(creditError)}</p>
              {simulation && <dl className="mt-4 divide-y divide-white/15">{creditRows(simulation, locale).slice(3).map(([label, value]) => <div key={label} className="flex flex-col sm:flex-row sm:justify-between gap-2 py-3 text-sm"><dt className="text-white/70">{tr(label)}</dt><dd className="font-medium sm:text-right">{tr(value)}</dd></div>)}</dl>}
              <p className="text-xs leading-relaxed text-white/70 mt-4">{tr(CREDIT_NOTICE)}</p>
            </section>}
            <section className="rounded-2xl bg-white p-6 sm:p-8">
              <h2 className="font-bebas text-3xl mb-5">{tr(group.title)}</h2>
              {index === 2 && <p className="text-sm text-black/60 mb-5">{tr("Tous les revenus et charges sont exprimés dans la devise choisie (")}{tr(values.currency)}{tr("). IBAN et SWIFT sont facultatifs à ce stade. Le numéro de sécurité sociale est également facultatif : ne le renseignez que si sa nécessité vous a été expliquée.")}</p>}
              <div className="grid sm:grid-cols-2 gap-5">{group.fields.map(field => <div key={field.key} className="min-w-0">
                <label htmlFor={field.key} className="block text-sm mb-2">{tr(field.label)} {tr(field.optional ? <span className="text-black/50">{tr("(facultatif / si applicable)")}</span> : '*')}</label>
                {field.options ? <select id={field.key} name={field.key} required={!field.optional} value={values[field.key] || ''} onChange={event => change(field.key, event.target.value)} className={inputClass} aria-invalid={!!errors[field.key]} aria-describedby={errors[field.key] ? `${field.key}-error` : undefined}>
                  <option value="">{tr("Sélectionner")}</option>{field.options.map(option => <option key={option} value={option}>{tr(option)}</option>)}
                </select> : <input id={field.key} name={field.key} type={field.type || 'text'} required={!field.optional} maxLength={field.maxLength || 254} min={field.type === 'number' ? 0 : field.type === 'date' ? '1900-01-01' : undefined} max={field.type === 'date' ? today || undefined : field.type === 'number' ? 1e12 : undefined} step={field.type === 'number' ? '0.01' : undefined} value={values[field.key] || ''} onChange={event => change(field.key, event.target.value)} className={inputClass} aria-invalid={!!errors[field.key]} aria-describedby={errors[field.key] ? `${field.key}-error` : undefined} />}
                {errors[field.key] && <p id={`${field.key}-error`} className="mt-2 text-sm text-red-700">{tr(errors[field.key])}</p>}
              </div>)}</div>
            </section>
          </div>)}
          <div className="rounded-xl bg-white p-6">
            <label className="flex items-start gap-3"><input id="certified" type="checkbox" checked={certified} onChange={event => setCertified(event.target.checked)} required aria-invalid={!!errors.certified} aria-describedby={errors.certified ? 'certified-error' : undefined} className="mt-1 h-5 w-5 shrink-0 accent-[#FD640F]" /><span className="text-sm leading-relaxed">{tr(CERTIFICATION)} *</span></label>
            {errors.certified && <p id="certified-error" className="text-red-700 text-sm mt-3">{tr(errors.certified)}</p>}
            <p className="mt-3 text-xs text-black/60">{tr("Cette déclaration accompagnera le document. Elle n’est pas une signature électronique certifiée. Aucune vérification n’a lieu tant que vous n’avez pas transmis le dossier à un destinataire.")}</p>
          </div>
          <div className="flex flex-wrap gap-3"><button type="submit" className={`${actionClass} !bg-[#FD640F]`}>{tr("Voir l’aperçu")}</button><button type="button" onClick={reset} className={actionClass}>{tr("Effacer le formulaire")}</button></div>
        </fieldset>
      </form> : <>
        <div className="application-preview space-y-6">
          <p className="text-sm text-black/60">{tr("Document confidentiel — demande non transmise.")}</p>
          {applicationSections(values, locale).map(section => <section key={section.title} className="rounded-2xl bg-white p-6 sm:p-8">
            <h2 className="font-bebas text-3xl mb-4">{tr(section.title)}</h2>
            <dl className="divide-y divide-black/10">{section.rows.map(([label, value]) => <div key={label} className="grid sm:grid-cols-2 gap-2 py-3 text-sm"><dt className="text-black/60">{tr(label)}</dt><dd className="font-medium whitespace-pre-wrap break-words min-w-0">{tr(value)}</dd></div>)}</dl>
          </section>)}
          <section className="rounded-xl bg-white p-6 text-sm leading-relaxed"><p>{tr(CERTIFICATION)}</p><p className="mt-2 font-semibold">{tr("Déclaration acceptée. Ne constitue pas une signature électronique certifiée.")}</p><p className="mt-4 text-black/60">{tr(CREDIT_NOTICE)}</p></section>
        </div>
        <div className="application-toolbar mt-8 space-y-5">
          <div className="flex flex-wrap gap-3"><button type="button" disabled={busy} onClick={() => { setPreview(false); setMessage(''); }} className={actionClass}>{tr("Modifier les informations")}</button><button type="button" disabled={busy} onClick={download} className={`${actionClass} !bg-[#FD640F]`}>{tr(busy ? 'Création du PDF…' : 'Télécharger le PDF')}</button><button type="button" onClick={() => window.print()} className={actionClass}>{tr("Imprimer / PDF")}</button></div>
          <section className="rounded-xl border border-black/10 bg-white p-5 text-sm leading-relaxed">
            <h2 className="font-semibold mb-2">{tr("Transmission directe à l’admin")}</h2>
            <p>{tr("En envoyant, vous transmettez toutes les valeurs de ce formulaire, y compris les champs facultatifs IBAN et numéro de sécurité sociale, au serveur sécurisé du site et à la boîte admin protégée. L’admin peut utiliser l’email saisi pour vous contacter. Pour toute demande acceptée par le serveur, le contenu sera automatiquement supprimé 30 jours après sa clôture par l’admin. L’envoi ne transmet pas le PDF téléchargé et ne constitue ni une décision ni un accord de financement.")}</p>
            <label className="mt-4 flex items-start gap-3 rounded-lg bg-[#F7F7F7] p-4"><input type="checkbox" checked={submissionConsent} onChange={event => { setSubmissionConsent(event.target.checked); setMessage(''); }} className="mt-1 h-5 w-5 shrink-0 accent-[#FD640F]"/><span>{tr("J’autorise expressément la transmission à l’admin de toutes les informations affichées dans cet aperçu, y compris les données facultatives sensibles, pour examiner ma demande et me contacter. J’ai compris la suppression 30 jours après clôture.")} *</span></label>
            {applicationCaptchaKey ? <div className="mt-4"><TurnstileField key={captchaRevision} siteKey={applicationCaptchaKey} action="application_submit" onToken={onCaptchaToken}/>{!captchaToken&&<button type="button" onClick={() => setCaptchaRevision(value => value + 1)} className="mt-2 text-xs underline">{tr("Relancer la vérification anti-robot")}</button>}</div> : <p className="mt-4 text-xs text-red-800">{tr("L’envoi direct n’est pas encore activé sur ce site. Le PDF reste disponible au téléchargement.")}</p>}
            <button type="button" disabled={busy || !submissionConsent || !captchaToken || !applicationCaptchaKey} className={`${actionClass} mt-4 !bg-[#FD640F]`} onClick={sendToAdmin}>{tr(busy ? 'Envoi en cours…' : 'Envoyer à l’admin')}</button>
          </section>
          <button type="button" disabled={busy} onClick={reset} className="text-sm underline underline-offset-4">{tr("Effacer toutes mes informations")}</button>
        </div>
      </>}
      <p role="status" aria-live="polite" className="application-toolbar mt-5 text-sm">{tr(message)}</p>
    </div>
  </main>;
}

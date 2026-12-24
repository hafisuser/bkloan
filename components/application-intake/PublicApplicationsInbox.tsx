'use client';
import { useActionState } from 'react';
import { APPLICATION_GROUPS, CERTIFICATION } from '@/lib/application';
import { closePublicApplication, type CloseApplicationState } from '@/lib/application-intake/actions';
import type { PublicApplication } from '@/lib/application-intake/admin';

function CloseForm({id}:{id:string}){
 const initial:CloseApplicationState={};const [state,action,pending]=useActionState(closePublicApplication,initial);
 return <form action={action} className="mt-5 rounded-xl border border-orange-200 bg-orange-50 p-4">
  <input type="hidden" name="id" value={id}/>
  <label className="block text-xs font-medium">Motif interne de clôture
   <input name="reason" required minLength={3} maxLength={300} className="mt-2 w-full rounded-lg border bg-white px-3 py-2" placeholder="Ex. Réponse envoyée, dossier traité"/>
  </label>
  <button disabled={pending} className="mt-3 rounded-lg bg-[#1B1A1B] px-4 py-2 text-xs text-white disabled:opacity-50">{pending?'Clôture…':'Clôturer la demande'}</button>
  {state.error&&<p role="alert" className="mt-2 text-xs text-red-800">{state.error}</p>}
  {state.success&&<p role="status" className="mt-2 text-xs text-green-800">{state.success}</p>}
 </form>;
}
function display(value:unknown){
 if(typeof value==='boolean')return value?'Oui':'Non';
 if(typeof value==='string')return value||'Non renseigné';
 if(value==null)return 'Non renseigné';
 return String(value);
}
export default function PublicApplicationsInbox({applications,role}:{applications:PublicApplication[];role:'owner'|'operator'|'auditor'}){
 const fresh=applications.filter(a=>a.status==='new');
 return <div className="space-y-6">
  <section className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm leading-relaxed text-[#6D431F]"><strong>Données personnelles sensibles — accès interne.</strong> Les demandes contiennent identité, coordonnées, revenus et peuvent contenir IBAN et numéro de sécurité sociale. Elles sont visibles seulement dans cet espace admin protégé; ne les copiez pas vers un email non sécurisé. Après clôture, le contenu est supprimé automatiquement 30 jours plus tard (balayage planifié toutes les cinq minutes). Les sauvegardes gérées par l’hébergeur peuvent suivre leur propre cycle de rétention.</section>
  <p className="text-sm text-[#7F8795]">{fresh.length} nouvelle(s) demande(s) · {applications.length} au total · les plus anciennes au-delà de 500 ne sont pas chargées.</p>
  {applications.length===0&&<section className="rounded-2xl border bg-white p-8 text-sm text-[#7F8795]">Aucune demande publique enregistrée.</section>}
  {applications.map(application=>{
   const payload=application.payload;const email=typeof payload.email==='string'?payload.email:'';
   return <article key={application.id} className="rounded-2xl border border-black/10 bg-white p-5 sm:p-7">
    <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
     <div><p className="text-xs uppercase tracking-wider text-[#BF4700]">{display(payload.expertise)} · {application.status==='new'?'Nouvelle':'Clôturée'}</p><h2 className="mt-2 text-xl font-semibold">{display(payload.firstName)} {display(payload.lastName)}</h2><p className="mt-1 text-xs text-[#7F8795]">Reçue le {new Date(application.created_at).toLocaleString('fr-FR',{timeZone:'UTC'})} UTC · Réf. {application.id}</p></div>
     {email&&<a className="rounded-lg border px-4 py-2 text-sm underline" href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Votre demande — HelvetiaFlow')}`}>Contacter par email ↗</a>}
    </header>
    <div className="mt-5 space-y-5">
     <section><h3 className="mb-2 text-sm font-semibold">Objet et simulation</h3><dl className="grid gap-2 sm:grid-cols-2">{([['Montant demandé',payload.amount],['Devise',payload.currency],['Durée (mois)',payload.repaymentMonths]] as [string,unknown][]).map(([label,value])=><div key={label} className="rounded-lg bg-[#F7F7F7] p-3 text-sm"><dt className="text-xs text-[#7F8795]">{label}</dt><dd className="mt-1 break-words">{display(value)}</dd></div>)}</dl></section>
     {APPLICATION_GROUPS.map(group=><section key={group.title}><h3 className="mb-2 text-sm font-semibold">{group.title}</h3><dl className="grid gap-2 sm:grid-cols-2">{group.fields.map(field=><div key={field.key} className="rounded-lg bg-[#F7F7F7] p-3 text-sm"><dt className="text-xs text-[#7F8795]">{field.label}{field.optional?' · facultatif':''}</dt><dd className="mt-1 whitespace-pre-wrap break-words">{display(payload[field.key])}</dd></div>)}</dl></section>)}
     <section className="rounded-lg border p-3 text-sm"><p><strong>Déclaration :</strong> {display(payload.certified)}</p><p className="mt-2 text-xs text-[#7F8795]">{display(payload.certificationText || CERTIFICATION)}</p><p className="mt-2 text-xs text-[#7F8795]">Consentement explicite à la transmission : {display(payload.transmissionConsent)}</p></section>
    </div>
    {application.status==='new'?role!=='auditor'?<CloseForm id={application.id}/>:<p className="mt-4 text-xs text-[#7F8795]">Votre rôle permet la consultation, pas la clôture.</p>:<p className="mt-4 text-xs text-[#7F8795]">Clôturée le {application.closed_at?new Date(application.closed_at).toLocaleString('fr-FR',{timeZone:'UTC'})+' UTC':'—'} · Suppression prévue {application.delete_after?new Date(application.delete_after).toLocaleString('fr-FR',{timeZone:'UTC'})+' UTC':'—'}.</p>}
   </article>;
  })}
 </div>;
}

import { readPublicApplications } from '@/lib/application-intake/admin';
import PublicApplicationsInbox from '@/components/application-intake/PublicApplicationsInbox';
export const dynamic='force-dynamic';
export default async function PublicApplicationsPage(){
 const page=await readPublicApplications();
 return <div className="hf-admin-content space-y-6"><header><p className="mb-2 text-[10px] uppercase tracking-[.2em] text-[#9299A5]">HelvetiaFlow / boîte privée</p><h1 className="text-3xl font-semibold tracking-tight">Demandes envoyées à l’admin</h1><p className="mt-3 text-sm text-[#7F8795]">Dossiers transmis volontairement par le formulaire public après l’aperçu.</p></header>
 {page.state==='ready'?<PublicApplicationsInbox applications={page.applications} role={page.role}/>:<section className="rounded-2xl border bg-white p-6 text-sm leading-relaxed">{page.state==='forbidden'?'Votre compte n’est pas habilité à consulter les demandes.':'La boîte est indisponible : vérifiez le pont privé, les migrations CLIENT et les habilitations. Aucun contenu ne sera affiché sans validation serveur.'}</section>}
 </div>;
}

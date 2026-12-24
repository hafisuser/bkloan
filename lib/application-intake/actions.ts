'use server';
import { revalidatePath } from 'next/cache';
import { requirePlatformContext } from '@/lib/platform-admin/bridge';
export type CloseApplicationState={error?:string;success?:string};
export async function closePublicApplication(_previous:CloseApplicationState,form:FormData):Promise<CloseApplicationState>{
 const id=String(form.get('id')||'');const reason=String(form.get('reason')||'').trim();
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||reason.length<3||reason.length>300)return {error:'Renseignez un motif de clôture valide.'};
 const ctx=await requirePlatformContext();if(ctx.state!=='ready')return {error:ctx.state==='forbidden'?'Action réservée au personnel habilité.':'Registre CLIENT indisponible.'};
 try{
  const {error}=await ctx.service.rpc('client_application_admin_close',{p_actor:ctx.actor.id,p_id:id,p_reason:reason});
  if(error)return {error:error.message.includes('portal_staff_denied')?'Votre rôle ne peut pas clôturer une demande.':error.message.includes('application_not_found')?'Demande introuvable ou déjà supprimée.':'Clôture non confirmée. Actualisez avant de recommencer.'};
 }catch{return {error:'Clôture non confirmée. Actualisez avant de recommencer.'};}
 revalidatePath('/admin/candidatures');return {success:'Demande clôturée. Sa suppression automatique est programmée 30 jours après la clôture.'};
}

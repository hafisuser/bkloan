'use server';
import {trackingReady} from '@/lib/withdrawal-tracking/config';
import { revalidatePath } from 'next/cache';
import { requirePlatformContext } from './bridge';
import { validatePlatformCommand } from './model';
export interface PlatformActionState {error?:string;success?:string;}
export async function mutatePlatform(_state:PlatformActionState,form:FormData):Promise<PlatformActionState>{
 const ctx=await requirePlatformContext();if(ctx.state!=='ready')return {error:ctx.state==='forbidden'?'Ce compte n’est pas autorisé à gérer les clients.':'Le pont privé vers le registre client est indisponible ou désactivé.'};
 const input=validatePlatformCommand(form);if(input?.command.startsWith('withdrawal_tracking_')&&!trackingReady())return {error:'Suivi administratif désactivé ou secret serveur absent.'};
 if(!input)return {error:'Saisie invalide : vérifiez les champs, le montant et le motif.'};
 const errors:Record<string,string>={portal_tracking_stale:'Le dossier a changé. Rechargez son suivi avant d’enregistrer.',portal_tracking_history:'Les étapes déjà confirmées ne peuvent plus être modifiées.',portal_tracking_incomplete:'Terminez les étapes administratives avant de consigner un paiement extérieur.',portal_invalid_steps:'Publiez de une à huit étapes, avec pourcentages strictement croissants de 1 à 99.',portal_tracking_closed:'Le dossier, le compte ou le profil ne permet plus de modifier le suivi.',portal_use_kyc_review:'La vérification exige une décision sur les trois pièces dans le dossier KYC du client.',portal_kyc_documents_required:'Le dernier dossier de trois pièces doit être transmis, vérifié et approuvé avant activation.',portal_kyc_stale:'Le profil a changé depuis la soumission. Un nouveau dossier est nécessaire.',portal_external_withdrawal_review:'Un retrait externe exige une vérification hors plateforme et une consignation dédiée, pas un traitement générique.',portal_use_credit_menu:'Traitez les études de crédit dans le menu Crédits avec une décision et un montant structurés.',portal_staff_denied:'Votre habilitation ne permet pas cette action.',portal_treasury_insufficient:'Trésorerie interne insuffisante. Aucune écriture ajoutée.',portal_insufficient_balance:'Annulation impossible : les fonds ne sont plus disponibles chez le destinataire.',portal_kyc_required:'Contrôlez l’identité et la confirmation email avant activation.',portal_account_invalid:'Compte, profil ou devise incompatible avec cette action.',portal_not_pending:'Cet élément a déjà été traité ou annulé.',portal_account_not_empty:'La clôture exige un solde nul et aucune demande en attente.',portal_duplicate:'Cet élément existe déjà ou la trésorerie est déjà initialisée.',portal_idempotency_conflict:'Référence déjà utilisée pour un autre contenu. Actualisez le suivi.'};
 try{
  if(input.command==='client_invite'){
   const {error:denied}=await ctx.service.rpc('client_admin_command',{p_actor:ctx.actor.id,p_command:'client_invite_prepare',p_data:input.data,p_request_id:input.requestId});if(denied)return {error:'Invitation non autorisée. Vérifiez votre habilitation et les champs.'};
   // Verified staff authorization BEFORE using the privileged invitation API. No password is generated.
   const site=process.env.CLIENT_SITE_URL;const {data,error}=await ctx.service.auth.admin.inviteUserByEmail(input.data.email,{data:{full_name:input.data.name,country:input.data.country},redirectTo:`${site}/espace-client/auth/retour`});
   if(error||!data.user)return {error:'L’invitation n’a pas été confirmée par le fournisseur. Vérifiez Auth et le suivi avant de réessayer. Aucun mot de passe n’est partagé ici.'};
   const {error:recordError}=await ctx.service.rpc('client_admin_command',{p_actor:ctx.actor.id,p_command:'client_mark_admin_created',p_data:{id:data.user.id,reason:input.data.reason},p_request_id:crypto.randomUUID()});
   if(recordError)return {error:'Identité invitée, mais rattachement administratif non confirmé. Vérifiez la liste des clients avant de réessayer.'};
  }else{
   const {error}=await ctx.service.rpc('client_admin_command',{p_actor:ctx.actor.id,p_command:input.command,p_data:input.data,p_request_id:input.requestId});if(error){const code=Object.keys(errors).find(k=>error.message.includes(k));return {error:code?errors[code]:'Action refusée ou service indisponible. Vérifiez le journal avant de réessayer.'};}
  }
 }catch{return {error:'Confirmation indisponible. Vérifiez le journal avant de recommencer ; conservez la même référence de saisie.'};}
 revalidatePath('/admin','layout');revalidatePath('/espace-client/compte','layout');return {success:'Action enregistrée et auditée dans le registre interne. Aucun paiement bancaire externe n’a été exécuté.'};
}

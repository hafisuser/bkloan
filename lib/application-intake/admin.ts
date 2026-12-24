import 'server-only';
import { requirePlatformContext } from '@/lib/platform-admin/bridge';

export type PublicApplication = { id:string; payload:Record<string,unknown>; status:'new'|'closed'; created_at:string; closed_at:string|null; delete_after:string|null };
export type PublicApplicationPage = { state:'ready'; role:'owner'|'operator'|'auditor'; applications:PublicApplication[] } | { state:'disabled'|'unavailable'|'forbidden' };
export async function readPublicApplications():Promise<PublicApplicationPage>{
  const ctx=await requirePlatformContext();if(ctx.state!=='ready')return {state:ctx.state};
  try{
    const {data,error}=await ctx.service.rpc('client_application_admin_list',{p_actor:ctx.actor.id});
    if(error)return {state:error.message.includes('portal_staff_denied')?'forbidden':'unavailable'};
    if(!data||!['owner','operator','auditor'].includes(data.role)||!Array.isArray(data.applications))return {state:'unavailable'};
    const applications=data.applications as PublicApplication[];
    if(applications.some(a=>!a||typeof a.id!=='string'||!a.payload||typeof a.payload!=='object'||!['new','closed'].includes(a.status)))return {state:'unavailable'};
    return {state:'ready',role:data.role,applications};
  }catch{return {state:'unavailable'};}
}

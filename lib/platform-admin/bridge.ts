import 'server-only';
import { resolveDatabaseEnvironment } from '@/lib/database/environment.mjs';
import {trackingReady} from '@/lib/withdrawal-tracking/config';
import {communicationsStatus} from '@/lib/communications/config';
import { createClient } from '@supabase/supabase-js';
import { createAdminAuthClient,requireAdmin } from '@/lib/admin/auth';
import { getClientAuthConfig } from '@/lib/client/auth-config';
import type { PlatformPage,PlatformSnapshot } from './model';
export function platformBridgeEnabled(){return process.env.ADMIN_CLIENT_BRIDGE_ENABLED==='true';}
/** Only server-side. Never pass this client/key to React props or a public identity SDK. */
export function createPlatformService(){
 const config=getClientAuthConfig();const key=resolveDatabaseEnvironment(process.env).serverKey;
 if(!platformBridgeEnabled()||!config||!key)return null;
 if(!/^sb_secret_[a-zA-Z0-9_-]{10,}$/.test(key)){try{if(JSON.parse(Buffer.from(key.split('.')[1]||'','base64url').toString()).role!=='service_role')return null;}catch{return null;}}
 return createClient(config.url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store'})}});
}
export async function requirePlatformContext(){
 const actor=await requireAdmin();if(!platformBridgeEnabled())return {state:'disabled' as const};
 const auth=await createAdminAuthClient();if(!auth)return {state:'unavailable' as const};
 // Explicit owner policy: password-only administration. Keep strict server-side identity,
 // email allowlist and CLIENT staff-role checks; do not trust a browser-supplied actor.
 try{const verified=await auth.auth.getUser();if(verified.error||verified.data.user?.id!==actor.id)return {state:'forbidden' as const};}catch{return {state:'unavailable' as const};}
 const service=createPlatformService();if(!service)return {state:'unavailable' as const};return {state:'ready' as const,actor,service};
}
export async function readPlatformAdmin():Promise<PlatformPage>{
 const ctx=await requirePlatformContext();if(ctx.state!=='ready')return {state:ctx.state};
 try{const {data,error}=await ctx.service.rpc('client_admin_snapshot',{p_actor:ctx.actor.id});if(error)return {state:error.message.includes('portal_staff_denied')?'forbidden':'unavailable'};
 if(data?.schema_version!==9||!['owner','operator','auditor'].includes(data.role)||!['clients','accounts','requests','operations','treasury','audit','notices','cards','credit_decisions','notification_policies','deliveries','documents','kyc_cases','withdrawal_tracking'].every(k=>Array.isArray(data[k])))return {state:'unavailable'};
 return {state:'ready',trackingReady:trackingReady(),snapshot:data as PlatformSnapshot,delivery:communicationsStatus()};}catch{return {state:'unavailable'};}
}

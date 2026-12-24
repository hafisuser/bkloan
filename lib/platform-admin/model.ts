import {parseTrackingSteps} from '@/lib/withdrawal-tracking/model';
import {NOTIFICATION_EVENTS,type CardRecord,type CreditDecision,type NotificationPolicy,type DeliveryStatus} from '@/lib/communications/model';
import { parseMinor, UUID } from '@/lib/group-finance/model';
import type { PortalAccount,PortalProfile,PortalRequest } from '@/lib/client-portal/model';
export const PLATFORM_SECTIONS=['','demandes','clients','comptes','transactions','depots','virements','validations','notifications','journal','cartes','credits','documents'] as const;
export const PLATFORM_CURRENCIES=['EUR','CHF','USD','CAD','GBP'] as const;
export const COUNTRIES=[{value:'LV',label:'Lettonie'},{value:'FR',label:'France'},{value:'ES',label:'Espagne'},{value:'DE',label:'Allemagne'},{value:'IT',label:'Italie'},{value:'BE',label:'Belgique'},{value:'CH',label:'Suisse'}];
/** Non-routable IBAN-shaped identifiers: deliberately invalid 00 check digits. */
export const INTERNAL_REFERENCE=/^(?:INT-[A-Z0-9-]{4,60}|(?:LV|FR|ES|DE|IT|BE|CH)00[A-Z0-9]{12,23})$/;
export interface PlatformClient extends PortalProfile {user_id:string;identifier:string;country:string;origin:string;email:string;email_confirmed:boolean;}
export interface PlatformAccount extends PortalAccount {user_id:string;client_name:string;identifier:string;}
export interface PlatformOperation {id:string;category:string;source_bucket:string;source_id:string|null;destination_bucket:string;destination_id:string|null;amount_minor:string;currency:string;reference:string;reason:string;metadata:Record<string,string>;actor_client:string|null;actor_admin:string|null;status:string;reversal_of:string|null;created_at:string;}
export interface RequestNotice {id:string;request_id:string;kind:string;title:string;body:string;amount_minor:string|null;currency:string|null;created_at:string;}
export interface PlatformSnapshot {withdrawal_tracking?:import('@/lib/withdrawal-tracking/model').TrackingSummary[];kyc_cases?:import('@/lib/client-verification/model').KycCase[];cards:CardRecord[];credit_decisions:CreditDecision[];notification_policies:NotificationPolicy[];deliveries:DeliveryStatus[];documents:{id:string;file_name:string}[];role:'owner'|'operator'|'auditor';staff_identifier:string;treasury_identifier:string|null;initialized:boolean;treasury:{currency:string;balance_minor:string}[];clients:PlatformClient[];accounts:PlatformAccount[];requests:(PortalRequest&{client_name:string;identifier:string;user_id:string})[];operations:PlatformOperation[];notices:RequestNotice[];audit:{id:string;admin_subject:string;action:string;entity_id:string;reason:string;created_at:string}[];}
export interface PlatformPage {trackingReady?:boolean;state:'ready'|'disabled'|'unavailable'|'forbidden';snapshot?:PlatformSnapshot;delivery?:{email_configured:boolean;email_enabled:boolean;documents_ready:boolean};}
export const PLATFORM_COMMANDS=['treasury_initialize','treasury_add','admin_transfer','external_credit','client_status','client_kyc','client_update','account_status','request_reject','request_process','operation_reverse','operation_suspend','notice_add','client_invite','card_create','card_status','credit_decide','notification_policy','withdrawal_record','kyc_decide','withdrawal_tracking_start','withdrawal_tracking_update','withdrawal_tracking_message'] as const;
export type PlatformCommand=typeof PLATFORM_COMMANDS[number];
export function validatePlatformCommand(form:FormData):{command:PlatformCommand;requestId:string;data:Record<string,string>}|null{
 const command=String(form.get('command')||'') as PlatformCommand,requestId=String(form.get('request_id')||'');if(!PLATFORM_COMMANDS.includes(command)||!UUID.test(requestId))return null;
 const data:Record<string,string>={};const text=(k:string,min=1,max=500)=>{const v=String(form.get(k)||'').trim();if(v.length<min||v.length>max)return false;data[k]=v;return true;};
 const id=(k='id')=>text(k,36,36)&&UUID.test(data[k]);const choice=(k:string,values:readonly string[])=>text(k)&&values.includes(data[k]);const money=()=>{const n=parseMinor(String(form.get('amount')||''));if(!n)return false;data.amount_minor=n;return true;};
 if(!text('reason',3,500))return null;
 switch(command){
 case 'treasury_initialize':{const acknowledgement=String(form.get('acknowledgement')||'');if(acknowledgement!=='on'&&acknowledgement!=='SOLDES_MANUELS_NON_JUSTIFIES')return null;data.acknowledgement='SOLDES_MANUELS_NON_JUSTIFIES';break;}
 case 'treasury_add':if(!money()||!choice('currency',PLATFORM_CURRENCIES)||!text('reference',3,160)||!text('external_name',2,150))return null;break;
 case 'admin_transfer':case 'external_credit':if(!money()||!id('account_id')||!text('reference',3,160))return null;if(command==='external_credit'&&(!text('external_name',2,150)||!text('external_number',3,100)))return null;break;
 case 'client_status':if(!id()||!choice('status',['pending','active','blocked']))return null;break;
 case 'client_kyc':if(!id()||!choice('kyc',['pending','verified','rejected']))return null;break;
 case 'client_update':if(!id()||!text('name',2,150)||!text('address',0,500)||!text('phone',0,30))return null;break;
 case 'account_status':if(!id()||!choice('status',['active','blocked','closed']))return null;break;
 case 'request_process':case 'request_reject':if(!id()||!text('response',3,4000))return null;break;
 case 'operation_reverse':case 'operation_suspend':if(!id())return null;break;
 case 'notice_add':if(!id()||!choice('kind',['information','instruction','fee'])||!text('title',3,150)||!text('body',3,2000))return null;if(data.kind==='fee'){if(!money()||!choice('currency',PLATFORM_CURRENCIES))return null;}else{data.amount_minor='';data.currency='';}break;
 case 'withdrawal_tracking_update':case 'withdrawal_tracking_start':{if(!id()||!text('steps',1,18000))return null;try{const steps=parseTrackingSteps(JSON.parse(data.steps));if(!steps)return null;data.steps=JSON.stringify(steps);if(command==='withdrawal_tracking_update'){if(!text('expected_steps',1,18000)||!text('expected_step',1,1)||! /^[1-8]$/.test(data.expected_step))return null;const expected=parseTrackingSteps(JSON.parse(data.expected_steps));if(!expected)return null;data.expected_steps=JSON.stringify(expected);}}catch{return null;}break;}
 case 'withdrawal_tracking_message':if(!id()||!text('body',3,2000))return null;break;
 case 'kyc_decide':if(!id()||!choice('decision',['approved','rejected'])||!text('response',3,2000)||!text('acknowledgement',1,40)||data.acknowledgement!=='DOCUMENTS_VERIFIES_HORS_PLATEFORME')return null;break;
 case 'withdrawal_record':if(!id()||!text('response',3,4000)||!text('bank_reference',3,160)||!text('acknowledgement',1,40)||data.acknowledgement!=='PAIEMENT_EXTERNE_VERIFIE')return null;break;
 case 'card_create':if(!id('user_id')||!text('issuer',2,100)||/[0-9][0-9 -]{10,}[0-9]/.test(data.issuer)||!choice('mode',['internal_record','existing_reference'])||!text('last4',4,4)||!/^\d{4}$/.test(data.last4)||!text('expiry_month',2,2)||!/^(0[1-9]|1[0-2])$/.test(data.expiry_month)||!text('expiry_year',4,4)||!/^20[0-9]{2}$/.test(data.expiry_year)||!choice('currency',PLATFORM_CURRENCIES))return null;break;
 case 'card_status':if(!id()||!choice('status',['recorded','suspended','archived']))return null;break;
 case 'credit_decide':if(!id()||!choice('decision',['approved','rejected'])||!text('response',3,4000))return null;if(data.decision==='approved'){if(!money())return null;data.approved_minor=data.amount_minor;delete data.amount_minor;}else data.approved_minor='';break;
 case 'notification_policy':if(!choice('event',NOTIFICATION_EVENTS.map(e=>e[0])))return null;data.in_app=form.get('in_app')==='on'?'true':'false';data.email=form.get('email')==='on'?'true':'false';break;
 case 'client_invite':if(!text('email',3,254)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)||!text('name',2,150)||!choice('country',COUNTRIES.map(c=>c.value)))return null;data.email=data.email.toLowerCase();break;
 }
 return {command,requestId,data};
}

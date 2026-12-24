import { NextRequest, NextResponse } from 'next/server';
import { getClientAuthConfig } from '@/lib/client/auth-config';
import { APPLICATION_GROUPS, type ApplicationValues } from '@/lib/application';
import { applicationIntakeConfig, submitApplication } from '@/lib/application-intake/server';
import { validateIntake } from '@/lib/application-intake/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const noStore = { 'Cache-Control': 'no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' };

async function readBoundedBody(request:NextRequest,maxBytes:number):Promise<string|null>{
  const reader=request.body?.getReader();if(!reader)return '';
  const chunks:Uint8Array[]=[];let length=0;
  try{
    while(true){const {done,value}=await reader.read();if(done)break;if(!value)continue;length+=value.byteLength;if(length>maxBytes){await reader.cancel();return null;}chunks.push(value);}
    const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  }catch{try{await reader.cancel();}catch{}return null;}
}

async function validTurnstile(token: string, expectedHost: string): Promise<boolean> {
  const secret = process.env.APPLICATION_TURNSTILE_SECRET?.trim();
  if (!secret) return false;
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result.success === true && result.action === 'application_submit' && result.hostname === expectedHost;
  } catch { return false; }
}

export async function POST(request: NextRequest) {
  const config = getClientAuthConfig();
  const intake = applicationIntakeConfig();
  if (!config || !intake.ready) return NextResponse.json({ error: 'unavailable' }, { status: 503, headers: noStore });
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(config.siteUrl).origin) return NextResponse.json({ error: 'invalid' }, { status: 403, headers: noStore });
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||'')) return NextResponse.json({ error: 'invalid' }, { status: 415, headers: noStore });
  const size = Number(request.headers.get('content-length') || 0);
  if (size > 24000) return NextResponse.json({ error: 'invalid' }, { status: 413, headers: noStore });
  let body: unknown;
  try {
    const raw = await readBoundedBody(request,24000);if(raw===null)return NextResponse.json({error:'invalid'},{status:413,headers:noStore});
    body = JSON.parse(raw);
  } catch { return NextResponse.json({ error: 'invalid' }, { status: 400, headers: noStore }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'invalid' }, { status: 400, headers: noStore });
  const input = body as Record<string, unknown>;
  const allowed = new Set(['id','values','certified','consent','turnstileToken']);
  if (Object.keys(input).some(key => !allowed.has(key)) || typeof input.id !== 'string' || typeof input.turnstileToken !== 'string' || input.turnstileToken.length < 10 || input.turnstileToken.length > 4096 || input.consent !== true || !validateIntake(input.values, input.certified)) {
    return NextResponse.json({ error: 'invalid' }, { status: 400, headers: noStore });
  }
  const captchaOk = await validTurnstile(input.turnstileToken, new URL(config.siteUrl).hostname);
  if (!captchaOk) return NextResponse.json({ error: 'captcha' }, { status: 400, headers: noStore });
  const submittedValues = input.values as ApplicationValues;
  const values: ApplicationValues = Object.fromEntries([
    ['expertise', submittedValues.expertise], ['amount', submittedValues.amount], ['repaymentMonths', submittedValues.repaymentMonths], ['currency', submittedValues.currency],
    ...APPLICATION_GROUPS.flatMap(group => group.fields.map(field => [field.key, submittedValues[field.key] || ''])),
  ]);
  const result = await submitApplication(input.id, values);
  if (!result.ok) {
    const status = result.code === 'rate_limited' ? 429 : result.code === 'conflict' ? 409 : 503;
    return NextResponse.json({ error: result.code }, { status, headers: noStore });
  }
  return NextResponse.json({ ok: true, id: result.id }, { status: 201, headers: noStore });
}

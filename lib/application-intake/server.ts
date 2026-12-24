import 'server-only';
import { createHmac } from 'node:crypto';
import { CERTIFICATION, type ApplicationValues } from '@/lib/application';
import { createPlatformService, platformBridgeEnabled } from '@/lib/platform-admin/bridge';
import { resolveDatabaseEnvironment } from '@/lib/database/environment.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type IntakeResult = { ok: true; id: string } | { ok: false; code: string };

export function applicationIntakeConfig() {
  const siteKey = process.env.NEXT_PUBLIC_APPLICATION_TURNSTILE_SITE_KEY?.trim() || '';
  const secret = process.env.APPLICATION_TURNSTILE_SECRET?.trim() || '';
  return { ready: platformBridgeEnabled() && !!createPlatformService() && !!siteKey && secret.length >= 20, siteKey };
}

export async function submitApplication(id: string, values: ApplicationValues): Promise<IntakeResult> {
  if (!UUID.test(id) || !platformBridgeEnabled()) return { ok: false, code: 'unavailable' };
  const environment = resolveDatabaseEnvironment(process.env);
  if (!environment.serverKey) return { ok: false, code: 'unavailable' };
  const service = createPlatformService();
  if (!service) return { ok: false, code: 'unavailable' };
  const email = values.email.trim().toLowerCase();
  const emailHash = createHmac('sha256', environment.serverKey).update(email).digest('hex');
  try {
    const payload = { ...values, certified: true, certificationText: CERTIFICATION, transmissionConsent: true };
    const { data, error } = await service.rpc('client_application_submit', { p_id: id, p_payload: payload, p_email_hash: emailHash });
    if (error) {
      if (error.message.includes('application_rate_limited')) return { ok: false, code: 'rate_limited' };
      if (error.message.includes('application_idempotency_conflict')) return { ok: false, code: 'conflict' };
      return { ok: false, code: 'unavailable' };
    }
    return data?.id === id && ['new','closed'].includes(data.status) ? { ok: true, id } : { ok: false, code: 'unavailable' };
  } catch { return { ok: false, code: 'unavailable' }; }
}

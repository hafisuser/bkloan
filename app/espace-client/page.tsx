import { getI18n } from '@/lib/i18n/server';
import type { Metadata } from 'next';
import Footer from '@/components/Footer';
import PortalLanding from '@/components/portal/PortalLanding';
import { BRAND } from '@/lib/brand';
import { getAdminAuthConfig } from '@/lib/admin/auth-config';
import { getClientAuthConfig } from '@/lib/client/auth-config';

export async function generateMetadata(): Promise<Metadata> {
  const { t: tr } = await getI18n();
  return {
  title: tr(`Espace client — ${BRAND.name}`),
  description: tr(`Accès clients et administrateurs ${BRAND.name}. Connexion, inscription client et outils de préparation de financement.`),
  robots: { index: false, follow: false },
};
}
export default async function ClientSpacePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const client = getClientAuthConfig();
  const query = await searchParams;
  return <><PortalLanding settings={{ adminConfigured: !!getAdminAuthConfig(), clientConfigured: !!client, signupEnabled: client?.signupEnabled || false, captchaSiteKey: client?.captchaSiteKey || '' }} notice={query.confirmation === 'invalid' ? 'invalid' : query.confirmation === 'confirmed' ? 'confirmed' : query.password === 'updated' ? 'updated' : undefined} /><Footer homeLinks /></>;
}

import { getI18n } from '@/lib/i18n/server';
import { BRAND } from '@/lib/brand';
import type { Metadata } from 'next';
import ApplicationForm from '@/components/ApplicationForm';

export async function generateMetadata(): Promise<Metadata> {
  const { t: tr } = await getI18n();
  return {
  title: tr(`Faire une demande — ${BRAND.name}`),
  description: tr('Préparez une demande de prêt, d’investissement ou de crédit-bail. Aperçu et PDF locaux ; transmission à l’admin uniquement après confirmation explicite.'),
  robots: { index: false, follow: false },
};
}
export default function ApplicationPage() {
  return <ApplicationForm />;
}

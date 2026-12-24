import PlatformAdminWorkspace from '@/components/platform-admin/PlatformAdminWorkspace';
import { platformBridgeEnabled, readPlatformAdmin } from '@/lib/platform-admin/bridge';
import { PLATFORM_SECTIONS } from '@/lib/platform-admin/model';
import { notFound } from 'next/navigation';
import AdminWorkspace from '@/components/admin/AdminWorkspace';
import GroupWorkspace, { GROUP_SECTIONS } from '@/components/group-finance/GroupWorkspace';
import { readAdminProject } from '@/lib/admin/adapter';
import { getAdminSection } from '@/lib/admin/config';
import { readGroupFinance } from '@/lib/group-finance/data';
import { requireAdmin } from '@/lib/admin/auth';
export default async function AdminSection({ params, searchParams }: { params: Promise<{ section: string }>; searchParams: Promise<{ workspace?: string }> }) {
  const section = getAdminSection((await params).section);
  if (!section || !section.slug) notFound();
  if (section.slug === 'candidatures') {
    const { default: PublicApplicationsPage } = await import('../candidatures/page');
    return <PublicApplicationsPage />;
  }
  if ((platformBridgeEnabled() || ['demandes','cartes','credits','documents','notifications'].includes(section.slug)) && (PLATFORM_SECTIONS as readonly string[]).includes(section.slug)) return <PlatformAdminWorkspace section={section.slug} page={await readPlatformAdmin()}/>;
  if (GROUP_SECTIONS.includes(section.slug)) {
    const identity = await requireAdmin();
    const page = await readGroupFinance((await searchParams).workspace);
    return <GroupWorkspace section={section.slug} page={page} actorId={identity.id} />;
  }
  const { snapshot } = await readAdminProject();
  return <AdminWorkspace section={section.slug} snapshot={snapshot} />;
}

'use client';
import { useI18n } from '@/components/i18n/LanguageProvider';
import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { cubicBezier, motion, useInView, useTransform, type MotionValue } from 'framer-motion';
import { portalCardRange, PORTAL_PIN_QUERY, PORTAL_MOTION_QUERY } from '@/lib/portal-motion';
import { MaskedHeading, usePortalMedia, useVerticalProgress, VerticalReveal } from './PortalMotion';
import { BrandWordmark } from '@/components/BrandIdentity';
import { BRAND } from '@/lib/brand';
import PortalAuthPanel, { type PortalAuthSettings } from './PortalAuthPanel';

// Adapted from the supplied Aerine section: 8-cell grid, staggered vertical card
// rise, rolling labels and corner brackets. No horizontal sweep or wheel hijack.
const CELLS = [
  { kind: 'service', name: 'Votre compte', text: 'Un compte d’accès personnel, distinct des accès administrateurs.', tag: 'Identité', detail: 'Email confirmé', href: '#connexion', icon: 'user', src: '/media/portal-account.webp', position: '50% 35%' },
  { kind: 'photo', src: '/media/portal-europe.jpg', alt: 'Illustration générée : un bureau contemporain ouvert sur une ville européenne au bord du Rhin.', caption: 'Une perspective européenne', position: '50% 45%' },
  { kind: 'service', name: 'Financement', text: 'Préparez votre projet et simulez vos mensualités avant toute démarche.', tag: 'Prêt direct', detail: 'Estimation indicative', href: '/#simulateur', icon: 'chart', src: '/media/portal-funding.webp', position: '50% 35%' },
  { kind: 'service', name: 'Investissement', text: 'Découvrez notre approche du capital et les risques à examiner.', tag: 'Développement', detail: 'Sans rendement garanti', href: '/#solutions', icon: 'globe', src: '/media/portal-investment.webp', position: '50% 35%' },
  { kind: 'service', name: 'Crédit-bail', text: 'Explorez le financement de vos équipements professionnels.', tag: 'Équipements', detail: 'Selon éligibilité', href: '/#credit-bail', icon: 'building', src: '/media/portal-leasing.webp', position: '50% 35%' },
  { kind: 'service', name: 'Vos documents', text: 'Préparez et téléchargez votre demande en PDF dans votre navigateur.', tag: 'Documents', detail: 'Aucune archive serveur', href: '/demande', icon: 'document', src: '/media/portal-documents.webp', position: '50% 35%' },
  { kind: 'photo', src: '/media/portal-finance.jpg', alt: 'Illustration générée : un entrepreneur et une conseillère examinent des documents financiers dans un bureau européen.', caption: 'Le projet avant les chiffres', position: '50% 35%' },
  { kind: 'service', name: 'Administration', text: 'Un espace séparé pour les comptes expressément autorisés.', tag: 'Équipe', detail: 'Accès restreint', href: '#connexion', icon: 'lock', src: '/media/portal-administration.webp', position: '50% 35%' },
] as const;

export default function PortalLanding({ settings, notice }: { settings: PortalAuthSettings; notice?: 'invalid' | 'updated' | 'confirmed' }) {
 const { t: tr } = useI18n();
  return <main className="portal-page hf-login-page bg-[#E8E9ED] p-2 text-[#1B1A1B]">
    <section className="portal-intro relative overflow-hidden rounded-[18px] bg-[#FEFFFE] px-5 pb-8 pt-5 sm:px-9 lg:px-12 lg:pb-12">
      <header className="portal-header-enter flex flex-wrap items-center justify-between gap-5 border-b border-black/10 pb-5">
        <Link href="/" aria-label={tr(`${BRAND.name} — Accueil`)} className="text-[27px] sm:text-[30px]"><BrandWordmark /></Link>
        <nav aria-label={tr("Navigation espace client")} className="flex flex-wrap items-center gap-5 text-xs"><Link href="/#a-propos" className="hidden text-[#73767E] hover:text-black sm:inline">{tr("Notre approche")}</Link><a href="#plateforme" className="text-[#73767E] hover:text-black">{tr("La plateforme")}</a><a href="#connexion" className="flex items-center gap-2 rounded-full border border-black/15 px-4 py-2.5 font-medium hover:border-[#FD640F]">{tr("Se connecter ")}<Arrow /></a></nav>
      </header>
      <div className="hf-login-grid grid items-start gap-10 pb-4 pt-10 sm:pt-14 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12 xl:gap-20">
        <div className="hf-login-welcome lg:sticky lg:top-8">
          <p className="portal-label mb-6">{tr("VOTRE ESPACE FINANCIER, SIMPLEMENT.")}</p>
          <MaskedHeading lines={['Une vue claire.', 'Un lien direct.', 'Vos projets.']} className="text-[clamp(48px,5.5vw,88px)]" />
          <p className="portal-copy-enter mb-7 mt-7 max-w-[510px] text-[17px] leading-relaxed text-[#6E7179] sm:text-[19px]">{tr("Un point d’entrée pour les clients et les équipes ")}{BRAND.name}{tr(". Retrouvez votre accès et découvrez les solutions de financement de vos projets européens.")}</p>
          <BracketButton href="#plateforme">{tr("Découvrir la plateforme")}</BracketButton>
          <VerticalReveal className="relative mt-9 h-[220px] overflow-hidden rounded-[14px] bg-[#E5E5EC] sm:h-[260px] xl:h-[285px]" delay={0.15}>
            <Image src="/media/financing-workspace.jpg" alt={tr("Illustration générée : réunion de travail autour d’un dossier de financement.")} fill priority sizes="(min-width:1024px) 50vw, 100vw" unoptimized className="object-cover object-[50%_38%]" />
            <span className="absolute bottom-3 left-3 rounded-full bg-white px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider">{tr("Vos idées, au cœur de l’échange.")}</span>
          </VerticalReveal>
          <p className="mt-3 text-[10px] leading-relaxed text-[#92959B]">{tr("Illustrations générées. Aucun compte bancaire ni service de transaction n’est ouvert par cette page.")}</p>
        </div>
        <PortalAuthPanel settings={settings} notice={notice} />
      </div>
    </section>
    <div className="portal-scroll-cue" aria-hidden="true"><span>{tr("Défiler pour explorer")}</span><span className="portal-scroll-cue-arrow">↓</span></div>
    <PlatformGrid />
    <section className="hf-portal-framework mt-2 rounded-[18px] bg-[#1B1A1B] px-5 py-12 text-white sm:px-9 lg:px-12 lg:py-16">
      <VerticalReveal className="grid gap-8 lg:grid-cols-[1.3fr_1fr]"><div><p className="portal-label">{tr("(03) — Un cadre clair")}</p><h2 className="mt-5 max-w-[700px] text-[38px] font-medium leading-[1.05] tracking-[-0.035em] sm:text-[56px]">{tr("La clarté, avant")}<br />{tr("chaque étape.")}</h2></div><div className="space-y-5 pt-1 text-sm leading-relaxed text-white/65"><p>{tr("L’inscription crée uniquement un compte d’accès numérique après confirmation de votre email. Les paiements, virements, soldes et historiques de transactions ne sont pas activés.")}</p><p>{tr("Les demandes de financement restent préparées localement. Elles ne sont ni synchronisées avec votre compte ni déposées automatiquement auprès d’un établissement.")}</p><div className="flex flex-wrap gap-5 pt-3"><Link href="/mentions-legales" className="text-xs text-white underline underline-offset-4">{tr("Mentions légales")}</Link><Link href="/conditions-utilisation" className="text-xs text-white underline underline-offset-4">{tr("Conditions d’utilisation")}</Link><Link href="/mentions-legales#donnees-personnelles" className="text-xs text-white underline underline-offset-4">{tr("Confidentialité")}</Link></div></div></VerticalReveal>
    </section>
  </main>;
}

const riseEase = cubicBezier(0.16, 1, 0.3, 1);
function PlatformGrid() {
 const { t: tr } = useI18n();
  const pinned = usePortalMedia(PORTAL_PIN_QUERY);
  const enabled = usePortalMedia(PORTAL_MOTION_QUERY);
  const [reading, setReading] = useState(false);
  const section = useRef<HTMLElement>(null);
  const progress = useVerticalProgress(section, pinned);
  const rail = useTransform(progress, [0, 0.78], [0, 1]);
  return <section ref={section} id="plateforme" aria-labelledby="platform-title" data-testid="portal-platform"
    data-pinned={pinned} data-reading={reading}
    onFocusCapture={event => { if ((event.target as HTMLElement).matches(':focus-visible')) setReading(true); }}
    className="portal-platform relative mt-2 scroll-mt-2">
    <div className="portal-platform-stage rounded-[18px] bg-[#FEFFFE]">
      <VerticalReveal className="portal-platform-heading">
        <div><p className="portal-label">{tr("(02) — La plateforme")}</p><h2 id="platform-title" className="portal-heading mt-4 text-[42px] sm:text-[56px]">{tr("L’essentiel.")}<br />{tr("À portée de main.")}</h2></div>
        <div className="portal-platform-summary"><p>{tr("Un accès personnel, des outils de préparation et un cadre explicite. Explorez les points d’entrée de votre espace financier.")}</p><p className="portal-platform-hint">{tr("Prêt · Investissement · Crédit-bail ")}<span aria-hidden="true">↓</span></p></div>
      </VerticalReveal>
      <div className="portal-cards-grid">
        {CELLS.map((cell, index) => <PlatformCard key={`${pinned ? 'pinned' : 'flow'}-${index}`} cell={cell} index={index} progress={progress} pinned={pinned} enabled={enabled && !reading} />)}
      </div>
      <div className="portal-platform-bottom"><p>{tr("Les fonctionnalités dépendent de leur activation. Photos générées à titre illustratif.")}</p><span aria-hidden="true">{tr("Continuer à défiler ↓")}</span></div>
      {pinned && <div className="portal-scroll-rail" aria-hidden="true"><motion.div style={{ scaleY: rail }} /></div>}
    </div>
  </section>;
}

type PortalCell = typeof CELLS[number];
function PlatformCard({ cell, index, progress, pinned, enabled }: { cell: PortalCell; index: number; progress: MotionValue<number>; pinned: boolean; enabled: boolean }) {
 const { t: tr } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref, { once: true, margin: '0px 0px -24px 0px' });
  const range = portalCardRange(index);
  const y = useTransform(progress, range, [480, 0], { ease: riseEase });
  const opacity = useTransform(progress, range, [0.25, 1]);
  const photoY = useTransform(progress, [0, 1], [25, -25]);
  const scrollLinked = pinned && enabled;
  return <motion.div ref={ref} data-portal-card={index} className="portal-card-slot"
    style={scrollLinked ? { y, opacity } : undefined} initial={false}
    animate={scrollLinked ? undefined : enabled && !visible ? { y: 64, opacity: 0.25 } : { y: 0, opacity: 1 }}
    transition={{ duration: enabled ? 0.8 : 0, delay: enabled && !pinned ? index % 2 * 0.08 : 0, ease: [0.16, 1, 0.3, 1] }}>
    {tr(cell.kind === 'photo' ? <div className="portal-photo group relative h-full overflow-hidden rounded-[14px] bg-[#E5E5EC]">
      <motion.div className="absolute -inset-y-8 inset-x-0" style={scrollLinked ? { y: photoY } : undefined}>
        <Image src={cell.src} alt={tr(cell.alt)} fill sizes="(min-width:1024px) 25vw, (min-width:640px) 50vw, 100vw" unoptimized style={{ objectPosition: cell.position }} className="object-cover" />
      </motion.div>
      <span className="portal-photo-caption absolute bottom-3 left-3 right-3 w-fit rounded-full bg-white px-3 py-1.5 font-mono text-[9px] uppercase tracking-wider">{tr(cell.caption)}</span>
    </div> : <Link href={cell.href} className="portal-service portal-service-illustrated group relative flex h-full flex-col rounded-[14px] bg-[#F2F4F8]">
      <Image src={cell.src} alt="" aria-hidden="true" fill sizes="(min-width:1024px) 25vw, (min-width:640px) 50vw, 100vw" unoptimized style={{objectPosition:cell.position}} className="portal-service-image object-cover"/>
      <div className="portal-card-top flex items-start justify-between"><span className="portal-service-icon flex items-center justify-center rounded-[10px] bg-white"><ServiceIcon name={cell.icon} /></span><span className="portal-card-index font-mono text-[11px] text-black/35">{tr(String(index + 1).padStart(2, '0'))}</span></div>
      <div className="portal-service-info"><div className="portal-card-copy"><h3 className="portal-card-title font-medium"><span className="portal-roll-window"><span className="portal-roll block">{tr(cell.name)}</span><span aria-hidden="true" className="portal-roll block">{tr(cell.name)}</span></span></h3><p>{tr(cell.text)}</p></div>
      <div className="portal-card-detail"><span className="font-medium">{tr(cell.tag)}</span><span className="text-black/45">{tr(cell.detail)}</span></div></div>
      <span className="portal-corner absolute right-4 top-5 flex h-7 w-7 items-center justify-center rounded-full bg-[#FD640F] opacity-0"><Arrow /></span>
      {['tl','tr','bl','br'].map(corner => <span key={corner} aria-hidden="true" className={`portal-card-bracket portal-bracket-${corner}`} />)}
    </Link>)}
  </motion.div>;
}
export function BracketButton({ href, children }: { href: string; children: React.ReactNode }) {
 const { t: tr } = useI18n();
  return <a href={href} className="portal-bracket group relative inline-flex min-h-12 items-stretch gap-[3px] text-sm font-medium"><span className="portal-bracket-face relative flex items-center overflow-hidden bg-[#F0F1F5] px-6"><span className="portal-button-roll-window"><span className="portal-button-roll">{children}</span><span aria-hidden="true" className="portal-button-roll">{children}</span></span></span><span className="portal-bracket-face relative flex w-12 items-center justify-center bg-[#F0F1F5]"><span className="portal-button-arrow"><Arrow /><Arrow /></span></span>{['tl','tr','bl','br'].map(corner => <span key={corner} aria-hidden="true" className={`portal-bracket-${corner} pointer-events-none absolute h-[9px] w-[9px] border-[#1B1A1B]`} />)}</a>;
}
function Arrow() {
  return <svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M2 8h11M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
function ServiceIcon({ name }: { name: string }) {

  const paths: Record<string, string> = { user:'M20 21v-2a7 7 0 0 0-14 0v2 M17 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0', chart:'M4 20V4 M4 20h16 M8 15l4-5 3 2 5-8', globe:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M3 12h18 M12 3c-5 5-5 13 0 18 M12 3c5 5 5 13 0 18', building:'M4 21V8l8-5 8 5v13z M9 21v-7h6v7 M8 9h1 M15 9h1', document:'M14 3H6v18h13V8z M14 3v5h5 M9 12h7 M9 16h5', lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3' };
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

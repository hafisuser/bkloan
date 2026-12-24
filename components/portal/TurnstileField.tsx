'use client';
import { useI18n } from '@/components/i18n/LanguageProvider';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
interface TurnstileAPI {
  render(element: HTMLElement, options: { sitekey: string; action: string; size: 'invisible'; appearance: 'interaction-only'; language: string; callback: (token: string) => void; 'expired-callback': () => void; 'error-callback': () => void }): string;
  execute(id: string): void;
  remove(id: string): void;
}
declare global { interface Window { turnstile?: TurnstileAPI; } }
export default function TurnstileField({ siteKey, action, onToken }: { siteKey: string; action: string; onToken: (token: string) => void }) {
 const { t: tr, locale } = useI18n();
  const holder = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!loaded || !holder.current || !window.turnstile) return;
    const api = window.turnstile;
    let id: string | undefined;
    try {
      id = api.render(holder.current, {
        sitekey: siteKey,
        action,
        size: 'invisible',
        appearance: 'interaction-only',
        language: locale,
        callback: onToken,
        'expired-callback': () => onToken(''),
        'error-callback': () => { onToken(''); setFailed(true); },
      });
      api.execute(id);
    } catch { setFailed(true); }
    return () => { if (id) api.remove(id); };
  }, [loaded, siteKey, action, onToken, locale]);
  return <div className="text-xs text-[#6D6F76]">
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setLoaded(true)} onError={() => setFailed(true)} />
    <div ref={holder} aria-label={tr("Vérification anti-robot Cloudflare Turnstile")} data-testid="turnstile-invisible" />
    {!loaded && !failed && <p role="status">{tr("Chargement de la vérification anti-robot…")}</p>}
    {failed && <p role="alert">{tr("La vérification anti-robot ne peut pas être chargée. Réessayez après actualisation ou vérifiez vos protections réseau.")}</p>}
  </div>;
}

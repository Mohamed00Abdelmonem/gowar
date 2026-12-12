import { useEffect } from 'react';

interface PageSeoOptions {
  title: string;
  description: string;
  canonicalPath?: string;
  image?: string;
  jsonLd?: Record<string, unknown> | null;
  enabled?: boolean;
}

const SITE_ORIGIN = 'https://gowar.shop';

function upsertMeta(attrName: 'name' | 'property', attrValue: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

/**
 * Updates document title, meta description, Open Graph tags, canonical URL,
 * and structured JSON-LD schema for search engines (Google / Safari).
 */
export function usePageSeo({
  title,
  description,
  canonicalPath = '/',
  image,
  jsonLd,
  enabled = true,
}: PageSeoOptions): void {
  const serializedJsonLd = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;

    const cleanPath = canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`;
    const canonicalUrl = `${SITE_ORIGIN}${cleanPath}`;
    const resolvedImage = image
      ? image.startsWith('http')
        ? image
        : `${SITE_ORIGIN}${image.startsWith('/') ? '' : '/'}${image}`
      : `${SITE_ORIGIN}/pwa-512x512.png`;

    document.title = title;
    upsertMeta('name', 'description', description);
    upsertCanonical(canonicalUrl);

    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', resolvedImage);

    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', resolvedImage);

    const scriptId = 'gowar-page-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (serializedJsonLd) {
      if (!scriptEl) {
        scriptEl = document.createElement('script');
        scriptEl.id = scriptId;
        scriptEl.type = 'application/ld+json';
        document.head.appendChild(scriptEl);
      }
      scriptEl.textContent = serializedJsonLd;
    } else if (scriptEl) {
      scriptEl.remove();
    }
  }, [enabled, title, description, canonicalPath, image, serializedJsonLd]);
}

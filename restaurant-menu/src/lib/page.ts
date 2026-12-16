// The published page carries the menu inside it, so guests who open the public
// link (no Claude account needed) always see the menu as it was last published.
import type { MenuData } from '../types';

const DATA_ID = 'menu-data';
// Built at run time so the minified bundle never holds a literal script tag:
// the bundle itself is inlined in a script element, which one would close early.
const SCRIPT = ['scr', 'ipt'].join('');

/** The menu baked into this page at its last publish, if any. */
export function readBaked(): unknown {
  try {
    const el = document.getElementById(DATA_ID);
    const txt = el?.textContent?.trim();
    return txt && txt !== 'null' ? JSON.parse(txt) : null;
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** What may leave the owner's device: no device PIN, nothing embedded as data: (photos go to assets first). */
export function publicCopy(d: MenuData): MenuData {
  const settings = { ...d.settings };
  delete settings.adminPin;
  return { ...d, settings };
}

export function hasInlinePhotos(d: MenuData): boolean {
  const isData = (v?: string) => !!v && v.startsWith('data:');
  return (
    isData(d.settings.logo) ||
    isData(d.settings.cover) ||
    d.categories.some((c) => isData(c.image)) ||
    d.items.some((i) => isData(i.image) || isData(i.thumb))
  );
}

export const ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#6e1a2c"/><g fill="none" stroke="#f1e6d6" stroke-width="14" stroke-linecap="round"><path d="M206 120c-14 18 14 30 0 48M256 108c-14 18 14 30 0 48M306 120c-14 18 14 30 0 48"/></g><text x="256" y="330" text-anchor="middle" font-family="Georgia,serif" font-size="150" font-weight="700" fill="#f1e6d6">OFF</text><text x="265" y="400" text-anchor="middle" font-family="Georgia,serif" font-size="46" letter-spacing="18" fill="#d9c3a5">CAFE</text></svg>';

export const FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=El+Messiri:wght@500;600;700&family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500&display=swap';

/**
 * A complete copy of this page with `data` baked in. The app's own script and
 * styles are read from the tagged elements the artifact build puts in the page
 * (#app-js, #app-css); the rest is written here, never taken from the live DOM.
 */
export function buildPageHtml(data: MenuData, doc: Document = document): string {
  if (!__CLOUD__) throw new Error('source-missing');
  const js = doc.getElementById('app-js')?.textContent;
  const css = doc.getElementById('app-css')?.textContent;
  if (!js || !css) throw new Error('source-missing');
  const s = data.settings;
  const title = esc(s.name.ar && s.name.en ? `${s.name.ar} · ${s.name.en}` : s.name.ar || s.name.en || 'Menu');
  const json = JSON.stringify(publicCopy(data)).replace(/</g, '\\u003c');
  const icon = `data:image/svg+xml,${encodeURIComponent(ICON_SVG)}`;
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<title>${title}</title>
<meta name="claude:search" content="${esc(SEARCH_TEXT)}" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="${esc(s.brandColor)}" />
<meta name="color-scheme" content="only light" />
<link rel="icon" href="${icon}" type="image/svg+xml" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="${FONTS_HREF}" />
<style id="app-css">${css}</style>
<${SCRIPT} type="module" id="app-js">${js}</${SCRIPT}>
</head>
<body>
<div id="root"><p style="font:16px system-ui;text-align:center;padding:40vh 16px 0;color:#85736b">${title}</p></div>
<${SCRIPT} type="application/json" id="${DATA_ID}">${json}</${SCRIPT}>
</body>
</html>
`;
}

export const SEARCH_TEXT =
  'A digital café menu for iPad and phones in Arabic and English, in burgundy, beige and white. Guests browse breakfast, sandwiches, burgers, coffee and juices as photo cards, ask an AI barista for suggestions, and build an order to show the waiter or send by WhatsApp. The owner edits items, prices and photos, and can import a menu from photos with AI. Similar to QR table menus.';

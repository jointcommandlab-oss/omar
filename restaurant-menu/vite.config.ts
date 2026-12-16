import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Two builds:
// - `npm run build`: the normal self-hosted app in dist/. base './' keeps every
//   asset path relative, so it works from any host or sub-folder.
// - `npm run build:artifact`: one self-contained index.html in dist-artifact/
//   for the Claude artifact page, which can republish itself with the menu baked
//   in (see src/lib/page.ts and scripts/artifact.mjs).
// The hosted site's own head: a description for search engines and link previews, in place
// of the tag the Claude page needs.
const siteHead = (): Plugin => ({
  name: 'site-head',
  transformIndexHtml: (html) =>
    html.replace(
      /<meta name="claude:search"[^>]*>/,
      `<meta name="description" content="منيو أوف كافيه: الريوق، الأكل، الحلا والمشروبات بالصور والأسعار. OFF CAFE menu with photos and prices." />
    <meta property="og:title" content="أوف كافيه · OFF CAFE" />
    <meta property="og:description" content="المنيو بالصور والأسعار · Menu with photos and prices" />
    <meta property="og:image" content="./icon-512.png" />`,
    ),
});

export default defineConfig(({ mode }) => {
  // __CLOUD__ switches the Claude-only code and wording on (see src/env.d.ts). Tests keep it on to cover that code.
  const define = { __CLOUD__: JSON.stringify(mode === 'artifact' || mode === 'test') };
  return mode === 'artifact'
    ? {
        base: './',
        publicDir: false,
        define,
        plugins: [react(), viteSingleFile({ removeViteModuleLoader: true })],
        build: { outDir: 'dist-artifact', emptyOutDir: true },
      }
    : { base: './', define, plugins: mode === 'test' ? [react()] : [react(), siteHead()] };
});

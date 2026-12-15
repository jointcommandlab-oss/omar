import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Two builds:
// - `npm run build`: the normal self-hosted app in dist/. base './' keeps every
//   asset path relative, so it works from any host or sub-folder.
// - `npm run build:artifact`: one self-contained index.html in dist-artifact/
//   for the Claude artifact page, which can republish itself with the menu baked
//   in (see src/lib/page.ts and scripts/artifact.mjs).
export default defineConfig(({ mode }) =>
  mode === 'artifact'
    ? {
        base: './',
        publicDir: false,
        plugins: [react(), viteSingleFile({ removeViteModuleLoader: true })],
        build: { outDir: 'dist-artifact', emptyOutDir: true },
      }
    : { base: './', plugins: [react()] },
);

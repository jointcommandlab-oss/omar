import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' keeps every asset path relative, so the built dist/ folder works
// from any host or sub-folder (Cloudflare Pages, Netlify, GitHub Pages, a USB stick).
export default defineConfig({ base: './', plugins: [react()] });

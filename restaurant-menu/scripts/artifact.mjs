// Turns Vite's single-file build into the artifact page:
// tags the app's script and styles (the page re-reads them by id when the owner
// publishes), inlines the icon, and drops links to files the artifact does not have.
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'dist-artifact/index.html';
let html = readFileSync(file, 'utf8');
const fail = (msg) => {
  console.error(`artifact build: ${msg}`);
  process.exit(1);
};

const scripts = html.match(/<script type="module"[^>]*>/g) ?? [];
if (scripts.length !== 1) fail(`expected one module script, found ${scripts.length}`);
html = html.replace(/<script type="module"[^>]*>/, '<script type="module" id="app-js">');

// The bundle holds the text '<style id="app-css">' (the page template), so
// match Vite's own element only.
const styles = html.match(/<style rel="stylesheet"[^>]*>/g) ?? [];
if (styles.length !== 1) fail(`expected one stylesheet element, found ${styles.length}`);
html = html.replace(/<style rel="stylesheet"[^>]*>/, '<style id="app-css">');

const js = html.slice(html.indexOf('<script type="module" id="app-js">') + 34, html.indexOf('</script>', html.indexOf('id="app-js"')));
if (/<\/script/i.test(js) || /<!--/.test(js)) fail('the inlined script contains </script or <!--');

const icon = readFileSync('public/icon.svg', 'utf8').trim();
html = html
  .replace(/<link rel="icon"[^>]*>/, `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}" type="image/svg+xml" />`)
  .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '')
  .replace(/\s*<link rel="manifest"[^>]*>/, '');

if (!html.startsWith('<!DOCTYPE html>')) fail('page must start with <!DOCTYPE html>');
if (!/<meta name="claude:search"/.test(html)) fail('missing claude:search meta');
writeFileSync(file, html);
console.log(`artifact page: ${file} (${(html.length / 1024).toFixed(0)} KiB)`);

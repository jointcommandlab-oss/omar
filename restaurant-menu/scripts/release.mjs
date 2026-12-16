// Puts the hosted site and its server into one folder ready to copy to a server:
// release/off-cafe-menu/ (and the same as a .tar.gz).
import { cpSync, rmSync, mkdirSync, readdirSync, readFileSync, copyFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const NAME = 'off-cafe-menu';
const out = path.join('release', NAME);
rmSync('release', { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync('dist', path.join(out, 'site'), { recursive: true });
// The server and the parts it is made of (not their tests).
for (const f of readdirSync('server')) if (f.endsWith('.mjs') && !f.endsWith('.test.mjs')) copyFileSync(path.join('server', f), path.join(out, f));
for (const f of ['Dockerfile', '.dockerignore', 'docker-compose.yml', 'Caddyfile', 'nginx.conf.example', 'menu.service', 'README.md']) copyFileSync(path.join('deploy', f), path.join(out, f));

// The built page and scripts alone, kept in the repository: the server installer joins them
// with public/ (photos, icons) so nothing has to be built on the server.
const bundle = path.join('deploy', 'site-bundle');
rmSync(bundle, { recursive: true, force: true });
mkdirSync(bundle, { recursive: true });
copyFileSync(path.join('dist', 'index.html'), path.join(bundle, 'index.html'));
cpSync(path.join('dist', 'assets'), path.join(bundle, 'assets'), { recursive: true });

// The package is the owner's own product: nothing in it names the tools it was built with.
const banned = /claude|anthropic|jointcommand/i;
const found = [];
let files = 0;
let bytes = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) walk(file);
    else {
      files++;
      bytes += statSync(file).size;
      if (banned.test(name) || banned.test(readFileSync(file).toString('latin1'))) found.push(file);
    }
  }
};
walk(out);
if (found.length) {
  console.error(`release: these files name a tool or an account:\n  ${found.join('\n  ')}`);
  process.exit(1);
}
execFileSync('tar', ['-czf', path.join('release', `${NAME}.tar.gz`), '-C', 'release', NAME]);
console.log(`release: ${out} (${files} files, ${(bytes / 1048576).toFixed(1)} MB) and release/${NAME}.tar.gz`);

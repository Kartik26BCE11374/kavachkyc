/**
 * GitHub Pages post-build step.
 * - Copies index.html to 404.html so deep links (e.g. /bank/alerts) boot the SPA.
 * - Adds .nojekyll so the /assets folder is served as-is.
 */
import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const dist = resolve(process.cwd(), 'dist');
const index = resolve(dist, 'index.html');

if (!existsSync(index)) {
  console.error('[postbuild-pages] dist/index.html missing — run vite build first.');
  process.exit(1);
}

copyFileSync(index, resolve(dist, '404.html'));
writeFileSync(resolve(dist, '.nojekyll'), '');
console.log('[postbuild-pages] wrote dist/404.html and dist/.nojekyll');

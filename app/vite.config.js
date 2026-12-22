// Builds the app from the WEBSITE'S OWN FILES in the repo root — there is no second copy of the UI.
// index.html there loads its scripts as globals in a fixed order (Babel in the browser). Here the same
// files, in the same order (read from index.html, so a new script is picked up by itself), become one
// module with React bundled, and Tailwind is compiled instead of loaded from a CDN.
import { defineConfig } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const site = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// Files the app needs next to index.html.
const ASSETS = {
  'damsgaard-invitational-logo.jpeg': 'image/jpeg',
  'privacy.html': 'text/html; charset=utf-8',
  'delete-account.html': 'text/html; charset=utf-8',
};
const SITE_JS  = 'virtual:di-site.jsx';
const SITE_CSS = 'virtual:di-site.css';

// The admin pages are standalone pages on the website. Each gets a generated copy here (not committed) with
// the CDN stylesheet swapped for the bundled one and the phone glue added; everything else is untouched.
const ADMIN = ['admin', 'accounts', 'shop-admin'];
function copyAdminPages() {
  for (const name of ADMIN) {
    let html = readFileSync(site(`${name}.html`), 'utf8');
    const swap = (from, to) => {
      if (html.split(from).length !== 2) throw new Error(`${name}.html: expected exactly one ${from}`);
      html = html.replace(from, to);
    };
    swap('<script src="https://cdn.tailwindcss.com"></script>', '<link rel="stylesheet" href="./src/admin.css">\n  <script type="module" src="./src/admin.js"></script>');
    swap('content="width=device-width, initial-scale=1.0"', 'content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover"');
    if (/(src|href)="https?:/.test(html)) throw new Error(`${name}.html loads something from another site; bundle it for the app`);
    writeFileSync(new URL(`./${name}.html`, import.meta.url), html);
  }
}
copyAdminPages();

function diSite() {
  return {
    name: 'di-site',
    resolveId: (id) => (id === SITE_JS || id === SITE_CSS ? `\0${id}` : null),
    load(id) {
      if (id !== `\0${SITE_JS}` && id !== `\0${SITE_CSS}`) return null;
      this.addWatchFile(site('index.html'));
      const html = readFileSync(site('index.html'), 'utf8');

      if (id.endsWith('.css')) {
        const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
        if (!css) this.error('No <style> found in the site’s index.html');
        return css;
      }

      const files = [...html.matchAll(/<script\s+type="text\/babel"\s+src="([^"?]+)/g)].map((m) => m[1]);
      if (!files.includes('app.js')) this.error('No script list found in the site’s index.html');
      const code = files.map((f) => { this.addWatchFile(site(f)); return readFileSync(site(f), 'utf8'); });
      return ["import React from 'react';", "import * as ReactDOM from 'react-dom/client';", ...code].join('\n');
    },
    generateBundle() {
      for (const name of Object.keys(ASSETS)) this.emitFile({ type: 'asset', fileName: name, source: readFileSync(site(name)) });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url || '').split('?')[0].slice(1);
        if (!Object.hasOwn(ASSETS, name)) return next();
        res.setHeader('Content-Type', ASSETS[name]);
        res.end(readFileSync(site(name)));
      });
    },
  };
}

export default defineConfig({
  base: './',   // relative assets: the app runs from capacitor://localhost (iOS) and https://localhost (Android)
  plugins: [diSite()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  oxc: { jsx: { runtime: 'classic' } },
  css: { postcss: { plugins: [tailwindcss({ content: [site('*.js'), ...ADMIN.map((n) => site(`${n}.html`))] }), autoprefixer()] } },
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022',
    rolldownOptions: { input: ['index', ...ADMIN].map((n) => fileURLToPath(new URL(`./${n}.html`, import.meta.url))) } },
});

/** Writes public/mebel/*.webp of the app, all or only the kinds that are named. Needs Playwright with Chromium, which the app itself does not. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = new URL('../../../public/mebel/', import.meta.url);
mkdirSync(out, { recursive: true });
const server = await createServer({ root: new URL('..', import.meta.url).pathname, server: { port: 8122 } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`${server.resolvedUrls.local[0]}tooling/pictures.html`);
await page.waitForFunction('window.names');
const only = process.argv.slice(2);
for (const [type, model] of await page.evaluate('names')) {
  if (only.length && !only.includes(type)) continue;
  const data = await page.evaluate(([t, m]) => window.picture(t, m), [type, model]);
  writeFileSync(new URL(`${type}${model ? `-${model}` : ''}.webp`, out), Buffer.from(data.split(',')[1], 'base64'));
}
await browser.close();
await server.close();

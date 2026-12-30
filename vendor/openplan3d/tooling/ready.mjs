/** A picture, the main colour and the size of every finished model in a folder: node tooling/ready.mjs <folder> <part> <of> */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const [folder, part = 0, of = 1] = process.argv.slice(2);
const files = readdirSync(folder)
  .filter((f) => f.endsWith('.glb'))
  .filter((f) => !existsSync(`${folder}/${f.slice(0, -4)}.look.json`))
  .filter((_, i) => i % Number(of) === Number(part));
const server = await createServer({
  root: new URL('..', import.meta.url).pathname,
  cacheDir: `/tmp/vite-ready-${part}`,
  server: { port: 8130 + Number(part), hmr: false },
});
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`${server.resolvedUrls.local[0]}tooling/pictures.html`);
await page.waitForFunction('window.ready');
for (const f of files) {
  const id = f.slice(0, -4);
  try {
    const { image, ...look } = await page.evaluate((b) => window.ready(b), readFileSync(`${folder}/${f}`).toString('base64'));
    writeFileSync(`${folder}/${id}.webp`, Buffer.from(image.split(',')[1], 'base64'));
    writeFileSync(`${folder}/${id}.look.json`, JSON.stringify(look));
  } catch (e) {
    console.error(id, e.message);
  }
}
await browser.close();
await server.close();

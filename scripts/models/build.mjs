/**
 * Builds src/three/models/*.glb from the parametric shapes of the Pascal bathroom plugin
 * (MIT, https://github.com/sudhir9297/pascal-cluster). The app loads only the result,
 * so the editor and its dependencies are not shipped.
 *
 *   git clone https://github.com/sudhir9297/pascal-cluster /tmp/pascal-cluster
 *   git -C /tmp/pascal-cluster checkout 357338ddb7e042498fca7b6e6ee2054edbeb70b7
 *   node scripts/models/build.mjs /tmp/pascal-cluster
 */
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/models/build.mjs <pascal-cluster folder>');

// Inside node_modules, so that the packages left out of the bundle are found.
const outfile = path.join(root, 'node_modules/.cache/models/fixtures.mjs');
await build({
  entryPoints: [path.join(here, 'fixtures.ts')],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'error',
  external: ['@gltf-transform/*', 'meshoptimizer'],
  nodePaths: [path.join(root, 'node_modules')],
  loader: { '.webp': 'empty', '.png': 'empty' },
  alias: {
    plugin: path.resolve(source, 'src'),
    '@pascal-app/core': path.join(here, 'core-shim.ts'),
    '@pascal-app/viewer': path.join(here, 'viewer-shim.ts'),
    '@pascal-app/editor': path.join(here, 'core-shim.ts'),
  },
});
const { exportAll } = await import(pathToFileURL(outfile).href);
for (const [name, bytes] of await exportAll()) {
  writeFileSync(path.join(root, 'src/three/models', `${name}.glb`), bytes);
  console.log(name, `${Math.round(bytes.length / 1024)} KB`);
}

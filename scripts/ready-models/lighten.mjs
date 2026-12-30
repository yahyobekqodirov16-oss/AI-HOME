/**
 * Makes light copies of the models of the Amazon Berkeley Objects for the phone: at most 3000 triangles, one 512 px picture,
 * meshopt. Its packages are not packages of the app: npm i @gltf-transform/core @gltf-transform/extensions
 * @gltf-transform/functions meshoptimizer sharp in a folder of its own, and run it there.
 *
 *   node lighten.mjs <ids.json> <folder> [part] [of]
 *
 * Then: node vendor/openplan3d/tooling/ready.mjs <folder> (picture, colour, size), a look at every picture, and list.py.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, quantize, reorder, joinPrimitives, flatten, join } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
sharp.concurrency(1);
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const [, , ids, folder, part = 0, of = 1] = process.argv;
const list = JSON.parse(fs.readFileSync(ids)).filter((_, i) => i % Number(of) === Number(part));
const out = folder.endsWith('/') ? folder : `${folder}/`;
fs.mkdirSync(out, { recursive: true });
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const id of list) {
  if (fs.existsSync(`${out}${id}.json`)) continue;
  try {
    const res = await fetch('https://amazon-berkeley-objects.s3.amazonaws.com/3dmodels/original/' + `${id.at(-1)}/${id}.glb`, {
      signal: AbortSignal.timeout(120000),
    });
    if (!res.ok) throw new Error('http ' + res.status);
    const raw = new Uint8Array(await res.arrayBuffer());
    const doc = await io.readBinary(raw);
    for (const m of doc.getRoot().listMaterials()) {
      const orm = m.getMetallicRoughnessTexture();
      if (orm) {
        const st = await sharp(orm.getImage()).stats();
        m.setRoughnessFactor((m.getRoughnessFactor() * (st.channels[1]?.mean ?? 200)) / 255).setMetallicFactor(
          (m.getMetallicFactor() * (st.channels[2]?.mean ?? 0)) / 255,
        );
      }
      m.setMetallicRoughnessTexture(null).setNormalTexture(null).setOcclusionTexture(null);
      if (m.getEmissiveTexture()) m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
      const c = m.getBaseColorTexture();
      if (c) {
        const alpha = m.getAlphaMode() !== 'OPAQUE';
        let im = sharp(c.getImage()).resize(512, 512, { fit: 'inside', withoutEnlargement: true });
        if (!alpha) im = im.removeAlpha();
        c.setImage(new Uint8Array(await im.webp({ quality: 68, effort: 5 }).toBuffer())).setMimeType('image/webp');
      }
    }
    for (const e of doc.getRoot().listExtensionsUsed())
      if (!/quantization|meshopt|transmission/i.test(e.extensionName)) e.dispose();
    const { EXTTextureWebP } = await import('@gltf-transform/extensions');
    doc.createExtension(EXTTextureWebP).setRequired(true);
    let tris = 0;
    for (const m of doc.getRoot().listMeshes())
      for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
    await doc.transform(
      dedup(),
      prune(),
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, 3000 / tris), error: 0.02 }),
      prune({ keepAttributes: false }),
      reorder({ encoder: MeshoptEncoder }),
      quantize({ quantizePosition: 12, quantizeNormal: 8, quantizeTexcoord: 11 }),
    );
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    let left = 0;
    for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) left += p.getIndices().getCount() / 3;
    const bin = await io.writeBinary(doc);
    fs.writeFileSync(`${out}${id}.glb`, bin);
    fs.writeFileSync(`${out}${id}.json`, JSON.stringify({ raw: raw.length, size: bin.length, tris, left }));
  } catch (e) {
    fs.appendFileSync(`${out}errors.txt`, `${id} ${e.message}\n`);
  }
}

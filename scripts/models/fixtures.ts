// @ts-nocheck: "plugin/*" exists only while scripts/models/build.mjs runs.
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, quantize, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Box3, Group, Mesh } from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildBathtubGeometry } from 'plugin/bathtub/geometry';
import { BathtubNode } from 'plugin/bathtub/schema';
import { buildCountertopBasinGeometry } from 'plugin/countertop-basin/geometry';
import { CountertopBasinNode, FullPedestalBasinNode } from 'plugin/countertop-basin/schema';
import { buildFloorStandingToiletGeometry } from 'plugin/floor-standing-toilet/geometry';
import { FloorStandingToiletNode, toiletPresets } from 'plugin/floor-standing-toilet/schema';
import { buildFreestandingVanityGeometry } from 'plugin/freestanding-vanity/geometry';
import { FreestandingVanityNode, WallMountedVanityNode } from 'plugin/freestanding-vanity/schema';
import { buildFullPedestalBasinGeometry } from 'plugin/full-pedestal-basin/geometry';
import { buildAssemblyPreview } from 'plugin/shower-assembly/geometry';
import { assemblyPresetNode, showerAssemblyPresets } from 'plugin/shower-assembly/schema';
import { buildTapGeometry } from 'plugin/taps/geometry';
import { TapNode } from 'plugin/taps/schema';
import { buildWallHungToiletGeometry } from 'plugin/wall-hung-toilet/geometry';
import { WallHungToiletNode } from 'plugin/wall-hung-toilet/schema';

/** Parts of the plugin's shapes, by the paint the app gives them. Anything unlisted gets `other`. */
type Paints = Record<string, 'ceramic' | 'metal' | 'wood' | 'dark'>;
const CERAMIC: Paints = { ceramic: 'ceramic', seat: 'ceramic', tank: 'ceramic' };
const CABINET = {
  front: 'wood',
  carcass: 'wood',
  countertop: 'ceramic',
  interior: 'dark',
  hardware: 'metal',
  legs: 'metal',
  base: 'dark',
};

const seen = new Map<string, Set<string>>();

/** Sorts a shape's meshes by paint, in the coordinates of `root`. */
function collect(root: Group, paints: Paints, other: string, into: Map<string, unknown[]>, label: string) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof Mesh) || !o.visible || o.userData.slotType) return;
    const slot = String(o.userData.slotId ?? o.name);
    (seen.get(label) ?? seen.set(label, new Set()).get(label)).add(slot);
    const paint = paints[slot] ?? other;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
    g.morphAttributes = {};
    (into.get(paint) ?? into.set(paint, []).get(paint)).push(g);
  });
}

/** Drops triangles that no phone screen could show, then gives edges sharper than 35 degrees their own shading. */
function lighten(source) {
  const g = mergeVertices(source, 0.0001);
  const [index] = MeshoptSimplifier.simplify(
    new Uint32Array(g.index.array),
    new Float32Array(g.attributes.position.array),
    3,
    0,
    0.0006,
    ['ErrorAbsolute'],
  );
  g.setIndex([...index]);
  return toCreasedNormals(g, (35 * Math.PI) / 180);
}

interface Part {
  shape: Group;
  paints?: Paints;
  other: string;
}

async function toGlb(label: string, parts: Part[]): Promise<Uint8Array> {
  await MeshoptSimplifier.ready;
  const byPaint = new Map();
  for (const part of parts) collect(part.shape, part.paints ?? {}, part.other, byPaint, label);
  const doc = new Document();
  const buffer = doc.createBuffer();
  const mesh = doc.createMesh(label);
  for (const [paint, list] of byPaint) {
    const g = lighten(mergeGeometries(list));
    const accessor = (name: string) =>
      doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes[name].array)).setBuffer(buffer);
    mesh.addPrimitive(
      doc
        .createPrimitive()
        .setAttribute('POSITION', accessor('position'))
        .setAttribute('NORMAL', accessor('normal'))
        .setMaterial(doc.createMaterial(paint)),
    );
  }
  doc.createScene().addChild(doc.createNode(label).setMesh(mesh));
  // Half a millimetre of error on a two metre object is invisible, see lighten().
  await doc.transform(weld(), quantize(), prune());
  return new NodeIO().registerExtensions(KHRONOS_EXTENSIONS).writeBinary(doc);
}

/** Turns a shape to face the room (the plugin's face -z) and moves it so that its back touches z = 0, it is centred on x and (optionally) stands on the floor. */
function settle(shape: Group, floor = true): Group {
  shape.rotation.y = Math.PI;
  shape.updateMatrixWorld(true);
  const box = new Box3().setFromObject(shape);
  shape.position.z -= box.min.z;
  shape.position.x -= (box.min.x + box.max.x) / 2;
  if (floor) shape.position.y -= box.min.y;
  return shape;
}
const at = (shape: Group, x: number, y: number, z: number, turn = 0): Group => {
  shape.position.set(x, y, z);
  shape.rotation.y = turn;
  return shape;
};
const lift = (shape: Group, y: number): Group => {
  shape.position.y += y;
  return shape;
};
const strip = ({ label: _label, ...rest }) => rest;
const toiletPreset = (design: string) => strip(toiletPresets.find((p) => p.design === design));
const showerPreset = (id: string, changes = {}) => ({
  ...assemblyPresetNode(showerAssemblyPresets.find((p) => p.id === id)),
  ...changes,
});
const tap = (height: number) => buildTapGeometry(TapNode.parse({ height }));

function vanity(node, basin): Part[] {
  const cabinet = settle(buildFreestandingVanityGeometry(node), false);
  return [
    { shape: cabinet, paints: CABINET, other: 'wood' },
    {
      shape: at(buildCountertopBasinGeometry(CountertopBasinNode.parse(basin)), 0, node.height, 0.26, Math.PI),
      paints: { drain: 'metal' },
      other: 'ceramic',
    },
    { shape: at(tap(0.24), 0, node.height, 0.05, Math.PI), other: 'metal' },
  ];
}

export async function exportAll(): Promise<[string, Uint8Array][]> {
  const pedestal = settle(buildFullPedestalBasinGeometry(FullPedestalBasinNode.parse({ depth: 0.45 })));
  const pedestalBox = new Box3().setFromObject(pedestal);
  const fixtures: Record<string, Part[]> = {
    'unitaz-tejamkor': [
      {
        shape: settle(
          buildFloorStandingToiletGeometry(FloorStandingToiletNode.parse({ ...toiletPreset('two-piece-round'), depth: 0.46 })),
        ),
        paints: CERAMIC,
        other: 'metal',
      },
    ],
    'unitaz-ortacha': [
      {
        shape: settle(
          buildFloorStandingToiletGeometry(
            FloorStandingToiletNode.parse({ ...toiletPreset('two-piece-skirted'), depth: 0.49, baseDepth: 0.47 }),
          ),
        ),
        paints: CERAMIC,
        other: 'metal',
      },
    ],
    'unitaz-premium': [
      {
        shape: lift(settle(buildWallHungToiletGeometry(WallHungToiletNode.parse({})), false), 0.42),
        paints: CERAMIC,
        other: 'metal',
      },
    ],
    'rakovina-tejamkor': [
      { shape: pedestal, paints: { drain: 'metal' }, other: 'ceramic' },
      { shape: at(tap(0.14), 0, pedestalBox.max.y, 0.05, Math.PI), other: 'metal' },
    ],
    'rakovina-ortacha': vanity(
      FreestandingVanityNode.parse({ width: 0.57, depth: 0.42, height: 0.74, storageLayout: 'doors', doorCount: 2 }),
      { width: 0.42, depth: 0.32, height: 0.12 },
    ),
    'rakovina-premium': vanity(
      WallMountedVanityNode.parse({
        width: 0.57,
        depth: 0.42,
        height: 0.74,
        storageLayout: 'drawers',
        drawerRows: 2,
        frontStyle: 'flat',
        handleStyle: 'edge',
      }),
      { shape: 'rectangle', width: 0.42, depth: 0.32, height: 0.12, taper: 0.08 },
    ),
    vanna: [
      {
        shape: settle(buildBathtubGeometry(BathtubNode.parse({ shape: 'alcove', length: 1.7, width: 0.7, tapMount: 'none' }))),
        paints: { drain: 'metal', overflow: 'metal', hardware: 'metal' },
        other: 'ceramic',
      },
    ],
    'dush-tejamkor': [
      { shape: at(buildAssemblyPreview(showerPreset('classic-column', { spoutEnabled: false })), 0, 1.05, 0), other: 'metal' },
    ],
    'dush-ortacha': [{ shape: at(buildAssemblyPreview(showerPreset('round-column')), 0, 1.05, 0), other: 'metal' }],
    'dush-premium': [{ shape: at(buildAssemblyPreview(showerPreset('square-column')), 0, 1.05, 0), other: 'metal' }],
  };
  const out = [];
  for (const [name, parts] of Object.entries(fixtures)) {
    const all = new Box3();
    for (const { shape } of parts) all.union(new Box3().setFromObject(shape));
    const bytes = await toGlb(name, parts);
    console.log(
      name,
      'min',
      all.min
        .toArray()
        .map((v) => v.toFixed(2))
        .join(' '),
      'max',
      all.max
        .toArray()
        .map((v) => v.toFixed(2))
        .join(' '),
      [...seen.get(name)].join(','),
    );
    out.push([name, bytes]);
  }
  return out;
}

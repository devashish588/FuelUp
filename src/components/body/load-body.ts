import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { MuscleRegionId } from '@/lib/exercise/muscles';

/** Order written by scripts/body/build.py. */
export const PARTS = ['other', 'chest', 'front_delts', 'side_delts', 'biceps', 'forearms', 'abs', 'obliques', 'quads', 'traps', 'rear_delts', 'lats', 'upper_back', 'lower_back', 'triceps', 'glutes', 'hamstrings', 'calves', 'skin', 'tendon'] as const;

export interface Body {
  geometry: BufferGeometry;
  /** Where each muscle sits and which way it faces, to turn the body towards it. */
  centres: Map<string, { y: number; angle: number }>;
  partAt: (vertex: number) => MuscleRegionId | null;
}

/** Two source muscles span two groups; `split` says which side of the line a point is on. */
function resolve(region: number, split: number): number {
  if (split < 128) return region;
  if (PARTS[region] === 'obliques') return PARTS.indexOf('abs');
  if (PARTS[region] === 'lats') return PARTS.indexOf('lower_back');
  return region;
}

let cached: Promise<Body> | null = null;

export function loadBody(): Promise<Body> {
  cached ??= fetchBody().catch((error) => {
    cached = null; // let a later visit try again
    throw error;
  });
  return cached;
}

async function fetchBody(): Promise<Body> {
  const response = await fetch('/models/body.bin.gz');
  if (!response.ok) throw new Error(`Body model: ${response.status}`);
  let buffer = await response.arrayBuffer();
  const magic = new Uint8Array(buffer, 0, 2);
  // Some hosts unzip .gz files on the way, some don't.
  if (magic[0] === 0x1f && magic[1] === 0x8b) {
    buffer = await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const head = new DataView(buffer);
  const vertices = head.getUint32(4, true), indices = head.getUint32(8, true);
  const box = new Float32Array(buffer, 12, 6);
  const packed = new Uint16Array(buffer, 36, vertices * 4);
  const normals = new Int8Array(buffer, 36 + vertices * 8, vertices * 4);
  const index = new Uint16Array(buffer, 36 + vertices * 12, indices);

  const position = new Float32Array(vertices * 3);
  const normal = new Int8Array(vertices * 4);
  const part = new Uint8Array(vertices * 4); // region, split, occlusion
  const sums = new Map<number, { x: number; y: number; z: number; n: number }>();
  for (let i = 0; i < vertices; i++) {
    for (let a = 0; a < 3; a++) position[i * 3 + a] = box[a] + (packed[i * 4 + a] / 65535) * box[3 + a];
    normal.set([normals[i * 4], normals[i * 4 + 1], normals[i * 4 + 2], 0], i * 4);
    const region = packed[i * 4 + 3] & 255, split = packed[i * 4 + 3] >> 8;
    part.set([region, split, normals[i * 4 + 3] * 2, 0], i * 4);
    const id = resolve(region, split);
    const sum = sums.get(id) ?? { x: 0, y: 0, z: 0, n: 0 };
    // Count what can be seen: hidden inner faces point the wrong way. Right and left
    // would cancel out sideways, so fold both onto one side.
    const seen = (normals[i * 4 + 3] / 127) ** 2;
    sum.x += Math.abs(normals[i * 4]) * seen; sum.y += position[i * 3 + 1] * seen; sum.z += normals[i * 4 + 2] * seen; sum.n += seen;
    sums.set(id, sum);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
  geometry.setAttribute('part', new BufferAttribute(part, 4));
  geometry.setIndex(new BufferAttribute(new Uint16Array(index), 1));
  geometry.boundingSphere = null;
  geometry.computeBoundingSphere();

  const centres = new Map<string, { y: number; angle: number }>();
  for (const [id, s] of sums) {
    const facing = new Vector3(s.x, 0, s.z).normalize();
    // Mostly front or back, leaning to the side for muscles that wrap round.
    centres.set(PARTS[id], { y: s.y / s.n, angle: facing.z >= 0 ? -0.45 * (1 - facing.z) - 0.2 : Math.PI + 0.45 * (1 + facing.z) + 0.2 });
  }
  return {
    geometry,
    centres,
    partAt: (v) => {
      const id = PARTS[resolve(part[v * 4], part[v * 4 + 1])];
      return id === 'other' || id === 'skin' || id === 'tendon' ? null : id;
    },
  };
}

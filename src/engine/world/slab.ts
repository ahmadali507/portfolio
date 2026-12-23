import { BufferGeometry, Float32BufferAttribute } from 'three';

/**
 * A flat slab with rounded corners in plan and a softly rolled edge, centred on the origin and
 * facing +z. RoundedBoxGeometry cannot make this shape: its corner radius is limited to half the
 * thickness, so a thin plate comes out with square corners.
 *
 * UVs map the whole outline to 0..1 on both faces, so a texture fits the plate edge to edge.
 */
export function slabGeometry(
  width: number,
  height: number,
  depth: number,
  corner: number,
  bevel: number,
  cornerSegments = 6,
  bevelSegments = 3,
): BufferGeometry {
  const hx = width / 2;
  const hy = height / 2;
  const hz = depth / 2;
  const b = Math.min(bevel, hz, corner);
  const r = Math.min(corner, hx, hy);

  // The outline as arc centres plus outward normals; a ring at any inset shares the same normals.
  const cx: number[] = [];
  const cy: number[] = [];
  const nx: number[] = [];
  const ny: number[] = [];
  const quads: Array<[number, number, number]> = [
    [1, 1, 0],
    [-1, 1, Math.PI / 2],
    [-1, -1, Math.PI],
    [1, -1, Math.PI * 1.5],
  ];
  for (const [sx, sy, start] of quads) {
    for (let i = 0; i <= cornerSegments; i++) {
      const a = start + (i / cornerSegments) * (Math.PI / 2);
      cx.push(sx * (hx - r));
      cy.push(sy * (hy - r));
      nx.push(Math.cos(a));
      ny.push(Math.sin(a));
    }
  }
  const m = cx.length;

  // The profile from the front face, round the front bevel, down the wall, to the back face.
  const rings: Array<[number, number, number, number]> = []; // radius, z, normal out, normal z
  for (let i = 0; i <= bevelSegments; i++) {
    const a = (1 - i / bevelSegments) * (Math.PI / 2);
    rings.push([r - b + b * Math.cos(a), hz - b + b * Math.sin(a), Math.cos(a), Math.sin(a)]);
  }
  for (let i = 0; i <= bevelSegments; i++) {
    const a = (i / bevelSegments) * (Math.PI / 2);
    rings.push([r - b + b * Math.cos(a), -hz + b - b * Math.sin(a), Math.cos(a), -Math.sin(a)]);
  }

  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const push = (x: number, y: number, z: number, a: number, c: number, e: number): void => {
    pos.push(x, y, z);
    nor.push(a, c, e);
    uv.push(x / width + 0.5, y / height + 0.5);
  };

  for (const [rad, z, out, nz] of rings) {
    for (let j = 0; j < m; j++) push(cx[j]! + nx[j]! * rad, cy[j]! + ny[j]! * rad, z, nx[j]! * out, ny[j]! * out, nz);
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < m; j++) {
      const k = (j + 1) % m;
      const a = i * m + j;
      const c = i * m + k;
      index.push(a, a + m, c, c, a + m, c + m);
    }
  }
  // The two faces, as fans from the middle.
  const face = (ring: number, z: number, dir: 1 | -1): void => {
    const centre = pos.length / 3;
    push(0, 0, z, 0, 0, dir);
    const base = pos.length / 3;
    const rad = rings[ring]![0];
    for (let j = 0; j < m; j++) push(cx[j]! + nx[j]! * rad, cy[j]! + ny[j]! * rad, z, 0, 0, dir);
    for (let j = 0; j < m; j++) {
      const k = (j + 1) % m;
      if (dir > 0) index.push(centre, base + j, base + k);
      else index.push(centre, base + k, base + j);
    }
  };
  face(0, hz, 1);
  face(rings.length - 1, -hz, -1);

  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

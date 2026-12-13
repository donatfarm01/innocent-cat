// "The Cat Is Innocent" — one 1024x1024 PNG, drawn from flat shapes.
// A prim orange cat sits beside a birthday cake with a wedge missing.
// A trail of pink frosting pawprints leads from the cake straight to the
// cat, whose muzzle and front paw are still wearing the frosting.
// Deterministic, no network, no assets: shapes are rasterised here and
// encoded as PNG with node's zlib. Writes /output/entry.png by default;
// pass a path as argv[2] to write elsewhere (for local testing).

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const W = 1024;
const H = 1024;
const SS = 2; // supersampling factor, box-downscaled for clean edges

type RGB = [number, number, number];

const buf = new Float32Array(W * SS * H * SS * 3);

function hex(s: string): RGB {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W * SS || y >= H * SS) return;
  const i = (y * W * SS + x) * 3;
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
}

// Fill every supersampled pixel whose centre passes the shape test,
// restricted to a bounding box given in output coordinates.
function fill(
  c: RGB,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  test: (x: number, y: number) => boolean,
): void {
  const sx0 = Math.max(0, Math.floor(x0 * SS));
  const sy0 = Math.max(0, Math.floor(y0 * SS));
  const sx1 = Math.min(W * SS - 1, Math.ceil(x1 * SS));
  const sy1 = Math.min(H * SS - 1, Math.ceil(y1 * SS));
  for (let y = sy0; y <= sy1; y++) {
    for (let x = sx0; x <= sx1; x++) {
      if (test((x + 0.5) / SS, (y + 0.5) / SS)) setPx(x, y, c);
    }
  }
}

function ellipse(c: RGB, cx: number, cy: number, rx: number, ry: number, rot = 0): void {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const ext = Math.max(rx, ry) + 2;
  fill(c, cx - ext, cy - ext, cx + ext, cy + ext, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const u = (dx * cos + dy * sin) / rx;
    const v = (-dx * sin + dy * cos) / ry;
    return u * u + v * v <= 1;
  });
}

function circle(c: RGB, cx: number, cy: number, r: number): void {
  ellipse(c, cx, cy, r, r);
}

function rect(c: RGB, x0: number, y0: number, x1: number, y1: number): void {
  fill(c, x0, y0, x1, y1, (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
}

function rrect(c: RGB, x0: number, y0: number, x1: number, y1: number, r: number): void {
  fill(c, x0, y0, x1, y1, (x, y) => {
    const qx = Math.max(x0 + r - x, 0, x - (x1 - r));
    const qy = Math.max(y0 + r - y, 0, y - (y1 - r));
    return qx * qx + qy * qy <= r * r;
  });
}

function poly(c: RGB, pts: [number, number][]): void {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  fill(c, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  });
}

// Thick line segment with round caps.
function capsule(c: RGB, ax: number, ay: number, bx: number, by: number, r: number): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  fill(
    c,
    Math.min(ax, bx) - r - 2,
    Math.min(ay, by) - r - 2,
    Math.max(ax, bx) + r + 2,
    Math.max(ay, by) + r + 2,
    (x, y) => {
      let t = ((x - ax) * dx + (y - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = ax + t * dx - x;
      const py = ay + t * dy - y;
      return px * px + py * py <= r * r;
    },
  );
}

// Arc stroke: points on a circle between two angles, drawn as capsules.
function arc(
  c: RGB,
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
  thick: number,
): void {
  const steps = Math.max(8, Math.ceil(Math.abs(a1 - a0) * r / 4));
  let px = cx + r * Math.cos(a0);
  let py = cy + r * Math.sin(a0);
  for (let i = 1; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    capsule(c, px, py, x, y, thick);
    px = x;
    py = y;
  }
}

// Elliptical sector (a wedge cut out of an ellipse), angles in radians.
function sector(
  c: RGB,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  a0: number,
  a1: number,
): void {
  const ext = Math.max(rx, ry) + 2;
  fill(c, cx - ext, cy - ext, cx + ext, cy + ext, (x, y) => {
    const u = (x - cx) / rx;
    const v = (y - cy) / ry;
    if (u * u + v * v > 1) return false;
    let a = Math.atan2(v, u);
    if (a < a0) a += Math.PI * 2;
    return a >= a0 && a <= a1;
  });
}

// One frosting pawprint: main pad plus three toes, rotated to heading.
function pawprint(c: RGB, cx: number, cy: number, s: number, rot: number): void {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const at = (u: number, v: number): [number, number] => [
    cx + (u * cos - v * sin) * s,
    cy + (u * sin + v * cos) * s,
  ];
  const [px, py] = at(0, 6);
  ellipse(c, px, py, 15 * s, 12 * s, rot);
  for (const [u, v] of [
    [-16, -8],
    [0, -14],
    [16, -8],
  ] as [number, number][]) {
    const [tx, ty] = at(u, v);
    ellipse(c, tx, ty, 7 * s, 9 * s, rot);
  }
}

// --- PNG encoding (truecolour, filter 0 rows, zlib via node) ---

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  let o = 0;
  for (let y = 0; y < H; y++) {
    raw[o++] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = ((y * SS + dy) * W * SS + x * SS + dx) * 3;
          r += buf[i];
          g += buf[i + 1];
          b += buf[i + 2];
        }
      }
      const n = SS * SS;
      raw[o++] = Math.round(r / n);
      raw[o++] = Math.round(g / n);
      raw[o++] = Math.round(b / n);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- The scene ---

const WALL = hex("#f6e3c5");
const FLOOR = hex("#c98a4b");
const FLOOR_LINE = hex("#b2763a");
const RUG = hex("#2e7f7a");
const RUG_IN = hex("#37938c");
const PINK = hex("#f27ba7");
const PINK_LIGHT = hex("#ffb3cd");
const PINK_DEEP = hex("#e2548c");
const CREAM = hex("#fff3df");
const SPONGE = hex("#f7d488");
const SPONGE_DARK = hex("#dfa94e");
const CHERRY = hex("#d63a4e");
const ORANGE = hex("#f59b3c");
const ORANGE_DARK = hex("#d97a26");
const INK = hex("#4a2c1a");
const TEAL = hex("#2a9d8f");
const YELLOW = hex("#f4c542");

function drawRoom(): void {
  rect(WALL, 0, 0, W, 770);
  rect(FLOOR, 0, 770, W, H);
  rect(hex("#e8cfa5"), 0, 752, W, 770);
  for (const y of [828, 896, 964]) rect(FLOOR_LINE, 0, y, W, y + 5);
  for (const [x, y] of [
    [180, 770],
    [520, 828],
    [860, 770],
    [330, 896],
    [700, 964],
    [90, 964],
  ] as [number, number][]) {
    rect(FLOOR_LINE, x, y, x + 5, y + 58);
  }
  // Bunting across the top corners: it was a party. It still is, for one guest.
  arc(hex("#b08968"), 512, -330, 470, Math.PI * 0.22, Math.PI * 0.78, 3);
  const flagCols = [PINK, TEAL, YELLOW, PINK_DEEP, TEAL, PINK, YELLOW];
  for (let i = 0; i < flagCols.length; i++) {
    const a = Math.PI * (0.27 + i * 0.077);
    const x = 512 + 470 * Math.cos(a);
    const y = -330 + 470 * Math.sin(a);
    poly(flagCols[i], [
      [x - 34, y],
      [x + 34, y],
      [x, y + 62],
    ]);
  }
  // Rug under both suspects.
  ellipse(RUG, 512, 878, 452, 108);
  ellipse(RUG_IN, 512, 878, 408, 88);
}

function drawCake(): void {
  const cx = 302;
  // Stand.
  ellipse(hex("#a06a35"), cx, 790, 196, 22);
  rect(hex("#dfe7ec"), cx - 26, 742, cx + 26, 782);
  ellipse(hex("#dfe7ec"), cx, 786, 96, 18);
  ellipse(hex("#eef4f8"), cx, 744, 222, 36);
  ellipse(hex("#cfdde6"), cx, 738, 222, 36);

  // Cake body: two pink layers with a cream seam.
  rrect(PINK, cx - 172, 596, cx + 172, 738, 26);
  rect(CREAM, cx - 172, 660, cx + 172, 684);
  ellipse(PINK_LIGHT, cx, 600, 172, 44);

  // The missing wedge, front-right: pale sponge cut faces.
  const a0 = Math.PI * 0.04;
  const a1 = Math.PI * 0.36;
  const e0: [number, number] = [cx + 172 * Math.cos(a0), 600 + 44 * Math.sin(a0)];
  const e1: [number, number] = [cx + 172 * Math.cos(a1), 600 + 44 * Math.sin(a1)];
  poly(SPONGE_DARK, [
    [cx, 600],
    e0,
    [e0[0], 736],
    [cx, 736],
  ]);
  poly(SPONGE, [
    [cx, 600],
    [cx, 736],
    [e1[0], 736],
    e1,
  ]);
  // Layer stripes showing in the cut.
  poly(PINK, [
    [cx, 660],
    [e0[0], 660],
    [e0[0], 684],
    [cx, 684],
  ]);
  poly(PINK_DEEP, [
    [cx, 660],
    [cx, 684],
    [e1[0], 684],
    [e1[0], 660],
  ]);
  sector(SPONGE, cx, 600, 172, 44, a0, a1);

  // Frosting drips down the front rim (skipping the wedge).
  for (let i = 0; i < 11; i++) {
    const a = Math.PI * (0.56 + i * 0.088);
    const x = cx + 166 * Math.cos(a);
    const y = 600 + 42 * Math.sin(a);
    circle(PINK_LIGHT, x, y + 14, 17);
  }
  ellipse(PINK_LIGHT, cx, 598, 150, 36);
  sector(SPONGE, cx, 600, 172, 44, a0, a1);

  // Cherries along the surviving rim.
  for (const a of [0.66, 0.86, 1.06, 1.26, 1.46, 1.66, 1.86]) {
    const x = cx + 128 * Math.cos(Math.PI * a);
    const y = 596 + 32 * Math.sin(Math.PI * a);
    capsule(hex("#5b8c3e"), x, y - 8, x + 9, y - 26, 3);
    circle(CHERRY, x, y, 17);
    circle(hex("#ff8fa0"), x - 6, y - 6, 5);
  }

  // Three candles, still lit. Nobody blew them out. Nobody touched anything.
  for (const [x, y, col] of [
    [cx - 88, 566, TEAL],
    [cx - 30, 548, YELLOW],
    [cx + 34, 560, PINK_DEEP],
  ] as [number, number, RGB][]) {
    rrect(col, x - 11, y, x + 11, y + 58, 6);
    rect(CREAM, x - 11, y + 14, x + 11, y + 24);
    rect(CREAM, x - 11, y + 36, x + 11, y + 46);
    ellipse(hex("#ffb703"), x, y - 18, 10, 17);
    ellipse(hex("#ffe29a"), x, y - 13, 5, 9);
  }

  // One pawprint pressed into the top frosting, beside the wedge.
  pawprint(PINK_DEEP, cx + 82, 618, 1.25, 0.45);

  // Crumbs where the wedge used to be.
  for (const [x, y, r] of [
    [cx + 196, 772, 9],
    [cx + 228, 748, 7],
    [cx + 168, 800, 6],
    [cx + 250, 786, 6],
  ] as [number, number, number][]) {
    circle(SPONGE_DARK, x, y, r);
  }
}

function drawTrail(): void {
  // The whole case, in pink: prints walking away from the cake to the cat.
  const prints: [number, number, number][] = [
    [448, 836, 0.42],
    [498, 888, 0.36],
    [550, 846, 0.3],
    [598, 894, 0.24],
  ];
  for (const [x, y, rot] of prints) pawprint(PINK, x, y, 1.4, rot);
}

function drawCat(): void {
  const cx = 756;
  ellipse(hex("#a06a35"), cx + 6, 920, 190, 26);

  // Tail curled round the side, tip resting by the front paws. Very composed.
  arc(ORANGE, cx + 62, 792, 138, -0.5, 1.95, 34);
  arc(ORANGE_DARK, cx + 62, 792, 138, 0.55, 0.78, 35);
  arc(ORANGE_DARK, cx + 62, 792, 138, 1.25, 1.48, 35);
  circle(CREAM, cx + 128, 900, 28);

  // Haunches and body.
  ellipse(ORANGE, cx - 118, 812, 76, 96, 0.35);
  ellipse(ORANGE, cx + 118, 812, 76, 96, -0.35);
  ellipse(ORANGE, cx, 700, 148, 188);
  ellipse(CREAM, cx, 716, 78, 116);

  // Back stripes peeking at the shoulders.
  for (const s of [-1, 1]) {
    capsule(ORANGE_DARK, cx + s * 128, 612, cx + s * 104, 648, 9);
    capsule(ORANGE_DARK, cx + s * 140, 676, cx + s * 112, 706, 9);
  }

  // Front legs straight down, paws together. A cat with nothing to hide.
  capsule(ORANGE_DARK, cx - 46, 764, cx - 46, 888, 34);
  capsule(ORANGE_DARK, cx + 46, 764, cx + 46, 888, 34);
  capsule(CREAM, cx - 46, 764, cx - 46, 888, 28);
  capsule(CREAM, cx + 46, 764, cx + 46, 888, 28);
  ellipse(CREAM, cx - 46, 898, 40, 24);
  ellipse(CREAM, cx + 46, 898, 40, 24);
  for (const s of [-1, 1]) {
    capsule(hex("#e3cfae"), cx + s * 46 - 13, 886, cx + s * 46 - 13, 904, 3);
    capsule(hex("#e3cfae"), cx + s * 46 + 13, 886, cx + s * 46 + 13, 904, 3);
  }
  // Except this paw, which is wearing the frosting.
  ellipse(PINK, cx - 46, 896, 42, 26);
  circle(PINK, cx - 74, 884, 15);
  circle(PINK, cx - 22, 878, 13);
  circle(PINK_LIGHT, cx - 56, 888, 9);

  // Ears.
  poly(ORANGE, [
    [cx - 126, 400],
    [cx - 108, 252],
    [cx - 14, 336],
  ]);
  poly(ORANGE, [
    [cx + 126, 400],
    [cx + 108, 252],
    [cx + 14, 336],
  ]);
  poly(hex("#ffb3cd"), [
    [cx - 100, 376],
    [cx - 92, 292],
    [cx - 42, 342],
  ]);
  poly(hex("#ffb3cd"), [
    [cx + 100, 376],
    [cx + 92, 292],
    [cx + 42, 342],
  ]);

  // Head.
  circle(ORANGE, cx, 438, 136);
  ellipse(ORANGE, cx - 104, 512, 52, 44, 0.5);
  ellipse(ORANGE, cx + 104, 512, 52, 44, -0.5);
  // Forehead stripes.
  for (const dx of [-42, 0, 42]) {
    capsule(ORANGE_DARK, cx + dx, 318, cx + dx, 356, 9);
  }
  // Muzzle.
  ellipse(CREAM, cx, 508, 76, 52);

  // Party hat, tilted. It was at the party. It saw nothing.
  poly(TEAL, [
    [cx - 128, 356],
    [cx - 44, 330],
    [cx - 118, 196],
  ]);
  circle(PINK, cx - 104, 300, 13);
  circle(YELLOW, cx - 92, 256, 11);
  circle(PINK, cx - 118, 196, 21);
  capsule(PINK_DEEP, cx - 128, 356, cx - 44, 330, 8);

  // Face: eyes serenely shut, a little too calm.
  arc(INK, cx - 56, 440, 30, Math.PI * 1.12, Math.PI * 1.88, 7);
  arc(INK, cx + 56, 440, 30, Math.PI * 1.12, Math.PI * 1.88, 7);
  // Small nose and a tiny, blameless mouth.
  poly(hex("#e2548c"), [
    [cx - 15, 486],
    [cx + 15, 486],
    [cx, 504],
  ]);
  arc(INK, cx - 16, 502, 16, Math.PI * 0.15, Math.PI * 0.95, 5);
  arc(INK, cx + 16, 502, 16, Math.PI * 0.05, Math.PI * 0.85, 5);
  // Whiskers.
  for (const s of [-1, 1]) {
    capsule(INK, cx + s * 62, 492, cx + s * 158, 472, 4);
    capsule(INK, cx + s * 64, 512, cx + s * 160, 514, 4);
    capsule(INK, cx + s * 60, 530, cx + s * 148, 552, 4);
  }
  // Blush.
  ellipse(hex("#ffb59a"), cx - 104, 512, 22, 13);
  ellipse(hex("#ffb59a"), cx + 104, 512, 22, 13);

  // And the frosting moustache it forgot to wipe off.
  circle(PINK, cx - 52, 528, 24);
  circle(PINK, cx - 26, 544, 19);
  circle(PINK, cx - 74, 512, 16);
  circle(PINK_LIGHT, cx - 58, 518, 9);
  circle(PINK, cx + 34, 548, 12);
}

drawRoom();
drawCake();
drawTrail();
drawCat();

const out = process.argv[2] ?? "/output/entry.png";
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, encodePng(), { mode: 0o644 });


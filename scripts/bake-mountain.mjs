// Sculpts the mountain once and writes public/scene/height.png (run by hand, only to change its shape):
//   node scripts/bake-mountain.mjs
// Red + green hold the height (12 bits), blue holds how open each spot is to the sky.
import { writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";

const N = 384;
let s = 20270101;
const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const perm = Array.from({ length: 256 }, (_, i) => i);
for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
const P = (i) => perm[i & 255];
const grad = (h, x, y) => { const a = (h / 256) * Math.PI * 2; return Math.cos(a) * x + Math.sin(a) * y; };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, f = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const a = grad(P(P(i) + j), u, v), b = grad(P(P(i + 1) + j), u - 1, v), c = grad(P(P(i) + j + 1), u, v - 1), d = grad(P(P(i + 1) + j + 1), u - 1, v - 1);
  const U = f(u), V = f(v);
  return (a + (b - a) * U + (c - a) * V + (a - b - c + d) * U * V) * 1.5;
};
const ridged = (x, y, oct) => { let sum = 0, amp = 0.5, prev = 1; for (let o = 0; o < oct; o++) { let n = 1 - Math.abs(noise(x, y)); n *= n; sum += n * amp * prev; prev = n; amp *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return sum; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Peaks: x, z, height, width. The first is the summit everyone climbs.
const PEAKS = [[0, 0, 1, 0.74], [0.5, -0.34, 0.6, 0.36], [-0.56, -0.42, 0.55, 0.38], [0.34, 0.5, 0.3, 0.27], [-0.72, 0.3, 0.33, 0.26], [0.8, 0.16, 0.38, 0.24], [-0.16, -0.78, 0.47, 0.34]];
const h = new Float64Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = (i / (N - 1)) * 2 - 1, z = (j / (N - 1)) * 2 - 1;
  const wx = x + noise(x * 2.3 + 5, z * 2.3) * 0.1, wz = z + noise(x * 2.3, z * 2.3 + 8) * 0.1;
  let y = 0;
  for (const [px, pz, ph, pw] of PEAKS) {
    const dx = wx - px, dz = wz - pz, a = Math.atan2(dz, dx), d = Math.hypot(dx, dz) / pw;
    // Sharp ribs run down from each top.
    const rib = 1 + 0.2 * Math.cos(a * 4 + px * 9 + 0.5) + 0.1 * Math.cos(a * 7 + 1.7);
    y = Math.max(y, ph * Math.pow(Math.max(0, 1 - d / (1.25 * rib)), 1.12));
  }
  const r = ridged(x * 2.6 + 3, z * 2.6 + 7, 6);
  y = y * (0.66 + 0.55 * r) + 0.1 * (r - 0.35);
  h[j * N + i] = y * (1 - smooth(0.82, 1, Math.hypot(x, z)));
}

// Rain: each drop picks up rock on steep ground and drops it on flat ground, which carves the gullies.
const at = (x, y) => { const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * N + i, a = h[k], b = h[k + 1], c = h[k + N], d = h[k + N + 1]; return { h: a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v, gx: (b - a) * (1 - v) + (d - c) * v, gy: (c - a) * (1 - u) + (d - b) * u }; };
const R = 3, brush = []; let bw = 0;
for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const w = Math.max(0, R - Math.hypot(x, y)); if (w) { brush.push([y * N + x, w]); bw += w; } }
for (let n = 0; n < 60000; n++) {
  let x = 5 + rnd() * (N - 11), y = 5 + rnd() * (N - 11), dx = 0, dy = 0, v = 1, w = 1, sed = 0;
  for (let step = 0; step < 48; step++) {
    const i = x | 0, j = y | 0, k = j * N + i, u = x - i, t = y - j, o = at(x, y);
    dx = dx * 0.08 - o.gx * 0.92; dy = dy * 0.08 - o.gy * 0.92;
    const l = Math.hypot(dx, dy); if (l < 1e-9) break; dx /= l; dy /= l; x += dx; y += dy;
    if (x < 4 || y < 4 || x > N - 6 || y > N - 6) break;
    const dh = at(x, y).h - o.h, cap = Math.max(-dh * 12, 0.0006) * v * w * 0.6;
    if (sed > cap || dh > 0) {
      const drop = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.3; sed -= drop;
      h[k] += drop * (1 - u) * (1 - t); h[k + 1] += drop * u * (1 - t); h[k + N] += drop * (1 - u) * t; h[k + N + 1] += drop * u * t;
    } else {
      const dig = Math.min((cap - sed) * 0.25, -dh); sed += dig;
      for (const [q, bwt] of brush) h[k + q] -= (dig * bwt) / bw;
    }
    v = Math.sqrt(Math.max(0, v * v - dh * 40)); w *= 0.985;
  }
}
// Settle the loose grit the drops leave behind.
for (let pass = 0; pass < 2; pass++) { const c = h.slice(); for (let k = N + 1; k < h.length - N - 1; k++) h[k] = (c[k] * 4 + (c[k - 1] + c[k + 1] + c[k - N] + c[k + N]) * 2 + c[k - N - 1] + c[k - N + 1] + c[k + N - 1] + c[k + N + 1]) / 16; }
let top = 0; for (const v of h) top = Math.max(top, v);
// The rain sharpens the summit into a needle; press the top part back into a broad pyramid.
const press = (v) => (v > 0.58 ? 0.58 + (v - 0.58) * 0.68 : v) / (0.58 + 0.42 * 0.68);
for (let k = 0; k < h.length; k++) h[k] = press(Math.max(0, h[k] / top));

// How much sky each spot sees: 16 directions, looking for the highest thing on the horizon.
const HEIGHT = 1.05; // must match TALL in src/components/mountain.ts
const raw = Buffer.alloc(N * (N * 3 + 1));
for (let j = 0; j < N; j++) { raw[j * (N * 3 + 1)] = 4; for (let i = 0; i < N; i++) {
  let open = 0;
  for (let a = 0; a < 16; a++) {
    const ca = Math.cos((a * Math.PI) / 8), sa = Math.sin((a * Math.PI) / 8); let hor = 0;
    for (let d = 1.5; d < 60; d *= 1.35) { const x = Math.round(i + ca * d), y = Math.round(j + sa * d); if (x < 0 || y < 0 || x >= N || y >= N) break; hor = Math.max(hor, ((h[y * N + x] - h[j * N + i]) * HEIGHT) / ((d * 2) / N)); }
    open += 1 - hor / Math.sqrt(1 + hor * hor);
  }
  const v = Math.round(h[j * N + i] * 4095), o = j * (N * 3 + 1) + 1 + i * 3;
  raw[o] = v >> 4; raw[o + 1] = (v & 15) * 17; raw[o + 2] = Math.round((open / 16) * 31) * 8;
} }
// PNG with the Paeth filter, written backwards so earlier pixels stay unfiltered.
const W = N * 3 + 1;
for (let j = N - 1; j >= 0; j--) for (let c = N * 3; c >= 1; c--) {
  const a = c > 3 ? raw[j * W + c - 3] : 0, b = j ? raw[(j - 1) * W + c] : 0, d = j && c > 3 ? raw[(j - 1) * W + c - 3] : 0;
  const p = a + b - d, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - d);
  raw[j * W + c] = (raw[j * W + c] - (pa <= pb && pa <= pc ? a : pb <= pc ? b : d)) & 255;
}
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o; };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
writeFileSync(new URL("../public/scene/height.png", import.meta.url), png);
console.log(`height.png ${(png.length / 1024).toFixed(0)} KB`);

// The live 3D mountain: plain WebGL2, no library. Loaded only after the page is usable (see Summit.tsx).
// World: x and z run from -1 to 1, y is up, the summit is near the middle and the camera looks from +z.

export type View = { progress: number; minutes: number; lights: boolean[] };
export type Mountain = { stop: () => void; show: (view: Omit<View, "minutes">) => void };

const TALL = 1.05; // must match HEIGHT in scripts/bake-mountain.mjs
const SEA = 0.2; // height of the sea of clouds
const GRID = 256;
const CAMPS = 12;
const APPROACH = 0.13; // share of the trail before day 1, where the team stands at the start

type V3 = [number, number, number];
type Sky = { top: V3; low: V3; sun: V3; dir: V3; fill: V3; cloud: V3; shade: V3; stars: number };

// The sky follows the clock: [minute of the day, look]. Colours in between are blended.
const NIGHT: Sky = { top: [0.012, 0.022, 0.06], low: [0.07, 0.13, 0.26], sun: [0.32, 0.42, 0.66], dir: [-0.62, 0.62, 0.48], fill: [0.05, 0.085, 0.17], cloud: [0.2, 0.28, 0.45], shade: [0.035, 0.06, 0.13], stars: 1 };
const DAWN: Sky = { top: [0.06, 0.1, 0.27], low: [0.86, 0.4, 0.2], sun: [2.3, 0.95, 0.36], dir: [-0.88, 0.27, 0.4], fill: [0.13, 0.15, 0.29], cloud: [1, 0.6, 0.42], shade: [0.2, 0.17, 0.32], stars: 0.25 };
const DAY: Sky = { top: [0.045, 0.17, 0.44], low: [0.36, 0.58, 0.8], sun: [1.75, 1.55, 1.25], dir: [-0.7, 0.62, 0.36], fill: [0.17, 0.25, 0.39], cloud: [0.93, 0.95, 0.98], shade: [0.38, 0.5, 0.68], stars: 0 };
const DUSK: Sky = { top: [0.05, 0.055, 0.19], low: [0.72, 0.24, 0.2], sun: [2.1, 0.66, 0.34], dir: [-0.9, 0.22, 0.38], fill: [0.11, 0.1, 0.24], cloud: [0.86, 0.43, 0.42], shade: [0.15, 0.11, 0.26], stars: 0.45 };
const HOURS: [number, Sky][] = [[0, NIGHT], [285, NIGHT], [365, DAWN], [415, DAWN], [520, DAY], [990, DAY], [1075, DUSK], [1120, DUSK], [1200, NIGHT], [1440, NIGHT]];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const unit = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };

function skyAt(minutes: number): Sky {
  const i = Math.max(1, HOURS.findIndex(([m]) => m >= minutes));
  const [m0, a] = HOURS[i - 1]!, [m1, b] = HOURS[i]!, t = (minutes - m0) / (m1 - m0);
  return { top: mix3(a.top, b.top, t), low: mix3(a.low, b.low, t), sun: mix3(a.sun, b.sun, t), dir: unit(mix3(a.dir, b.dir, t)), fill: mix3(a.fill, b.fill, t), cloud: mix3(a.cloud, b.cloud, t), shade: mix3(a.shade, b.shade, t), stars: mix(a.stars, b.stars, t) };
}

const HEAD = `#version 300 es
precision highp float;
uniform mat4 uCam; uniform vec3 uEye, uTop, uLow, uSun, uDir, uFill, uCloud, uShade, uFire;
uniform float uTime, uStars, uProgress, uPx; uniform vec2 uSize;
uniform sampler2D uGround, uNoise;
const float SEA = ${SEA.toFixed(3)};
// Like smoothstep, but also defined when it runs downwards (a > b).
float ramp(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
`;
const PAINT = `
vec3 finish(vec3 c) {
  c = max(c, 0.0) * 0.72;
  c = pow(clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0), vec3(1.0 / 2.2));
  return c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - 0.5) / 255.0;
}
vec3 air(vec3 dir) {
  float up = clamp(dir.y, 0.0, 1.0);
  vec3 c = mix(uLow, uTop, ramp(0.0, 1.0, pow(min(1.0, up * 4.2), 0.55)));
  vec3 glow = normalize(vec3(-0.62, 0.1, -1.0));
  return c + uSun * (pow(max(dot(dir, glow), 0.0), 7.0) * 0.16 + pow(max(dot(dir, glow), 0.0), 60.0) * 0.22) * (1.0 - uStars * 0.85);
}
`;

const SKY_V = `out vec2 vP; void main() { vP = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; gl_Position = vec4(vP, 0.99999, 1.0); }`;
const SKY_F = `in vec2 vP; out vec4 o; uniform vec3 uRight, uUp, uFwd; uniform vec4 uLens;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
float ridge(float a, float s) { return texture(uNoise, vec2(a * 0.11 * s, 0.31 * s)).r * 0.65 + texture(uNoise, vec2(a * 0.37 * s, 0.77)).r * 0.25 + texture(uNoise, vec2(a * 1.1 * s, 0.13)).r * 0.1; }
void main() {
  vec3 d = normalize(uFwd + uRight * (vP.x - uLens.z) * uLens.x + uUp * (vP.y - uLens.w) * uLens.y);
  vec3 c = air(d);
  float az = atan(d.x, -d.z);
  vec2 g = vec2(az, asin(clamp(d.y, -1.0, 1.0))) * 62.0, id = floor(g);
  float r = hash(id); vec2 p = fract(g) - 0.5 - (vec2(hash(id + 7.0), hash(id + 13.0)) - 0.5) * 0.7;
  float tw = 0.65 + 0.35 * sin(uTime * (0.6 + r * 2.0) + r * 60.0);
  c += vec3(0.85, 0.92, 1.0) * ramp(0.16, 0.0, length(p)) * step(0.72, r) * pow(r, 6.0) * tw * uStars * ramp(0.02, 0.3, d.y);
  // a thin band of far stars
  float band = exp(-pow((d.y - 0.42 - az * 0.45) * 5.0, 2.0));
  c += vec3(0.16, 0.2, 0.34) * band * texture(uNoise, vec2(az * 0.6, d.y * 1.3)).r * uStars * 0.5;
  // high thin cloud
  vec2 q = d.xz / max(d.y + 0.12, 0.05);
  float wisp = texture(uNoise, q * vec2(0.05, 0.16) + uTime * 0.0012).r * texture(uNoise, q * vec2(0.17, 0.4) - uTime * 0.0008).r;
  c = mix(c, uCloud, ramp(0.27, 0.55, wisp) * 0.26 * ramp(0.02, 0.2, d.y));
  // two far ranges, each paler with distance
  for (int i = 0; i < 2; i++) {
    float f = float(i), top = mix(0.0, -0.03, f) + (ridge(az + f * 3.0, 2.6 + f * 2.0) - 0.42) * mix(0.15, 0.17, f);
    float edge = ramp(top + 0.0025, top - 0.0025, d.y);
    vec3 far = mix(uLow, uFill * 1.7, mix(0.42, 0.68, f));
    c = mix(c, mix(far, uLow, ramp(0.0, 0.11, top - d.y) * 0.55), edge);
  }
  o = vec4(finish(c), 1.0);
}`;

const LAND_V = `layout(location=0) in float aH; out vec3 vW; out vec2 vT;
void main() { int n = ${GRID}; vec2 g = vec2(gl_VertexID % n, gl_VertexID / n) / float(n - 1); vT = g; vW = vec3(g.x * 2.0 - 1.0, aH, g.y * 2.0 - 1.0); gl_Position = uCam * vec4(vW, 1.0); }`;
const LAND_F = `in vec3 vW; in vec2 vT; out vec4 o;
float nz(vec2 p) { return texture(uNoise, p).r; }
void main() {
  vec4 g = texture(uGround, vT);
  vec3 n; n.xz = g.xy * 2.0 - 1.0; n.y = sqrt(max(0.02, 1.0 - dot(n.xz, n.xz)));
  float a = nz(vW.xz * 5.0 + vW.y * 2.0), b = nz(vW.zx * 13.0 - vW.y * 7.0), e = 0.012;
  // rock is rough: bend the normal with fine noise
  vec2 bump = vec2(nz(vW.xz * 9.0 + vec2(e, 0) + vW.y * 5.0) - nz(vW.xz * 9.0 - vec2(e, 0) + vW.y * 5.0), nz(vW.xz * 9.0 + vec2(0, e) + vW.y * 5.0) - nz(vW.xz * 9.0 - vec2(0, e) + vW.y * 5.0));
  float snow = ramp(0.36, 0.56, n.y + (a - 0.5) * 0.45 + (vW.y - 0.5) * 0.42);
  n = normalize(n + vec3(bump.x, 0.0, bump.y) * mix(2.6, 0.5, snow));
  float strata = nz(vec2(vW.y * 3.1 + a * 0.18, (vW.x + vW.z) * 0.22));
  // cracks run down the steep faces
  float face = abs(n.x) > abs(n.z) ? vW.z : vW.x, crack = nz(vec2(face * 9.0, vW.y * 2.2)) * 0.6 + nz(vec2(face * 21.0 + a, vW.y * 6.0)) * 0.4;
  vec3 rock = mix(vec3(0.06, 0.062, 0.078), vec3(0.27, 0.215, 0.18), strata * 0.6 + b * 0.25 + (crack - 0.5) * 1.1);
  vec3 col = mix(rock, vec3(0.86, 0.9, 0.96), snow);
  float ao = g.a * g.a, sun = max(dot(n, uDir), 0.0) * g.b;
  // snow lets a little light through, so its shadows are never hard
  sun = mix(sun, sun * 0.86 + 0.14 * max(0.0, dot(n, uDir) * 0.5 + 0.5) * g.b, snow);
  vec3 eye = normalize(uEye - vW);
  vec3 lit = uSun * sun + uFill * (0.55 + 0.75 * n.y) * ao * 1.5 + uShade * max(0.0, 0.5 - n.y * 0.5) * 0.5;
  lit += air(reflect(-eye, n)) * pow(1.0 - max(dot(n, eye), 0.0), 4.0) * 0.35 * snow * ao;
  vec3 f = uFire - vW; float fd = dot(f, f);
  lit += vec3(1.0, 0.5, 0.14) * (0.0065 / (0.0035 + fd)) * max(0.25, dot(n, normalize(f + n * 0.02))) * (0.35 + 0.9 * uStars) * (0.92 + 0.08 * sin(uTime * 7.0) * sin(uTime * 3.1));
  col *= lit;
  // mist gathers low and far away
  float dist = length(uEye - vW);
  float low = ramp(SEA + 0.2, SEA - 0.02, vW.y + (a - 0.5) * 0.12);
  col = mix(col, mix(uShade, uCloud, 0.45), low * 0.7);
  col = mix(col, mix(uLow, uFill * 1.6, 0.35), ramp(2.3, 5.2, dist) * 0.75);
  o = vec4(finish(col), 1.0);
}`;

const CLOUD_V = `uniform float uLayer; out vec3 vW; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) - 0.5; vec2 q = p * 16.0; vW = vec3(q.x - 4.0, SEA - 0.075 + uLayer * 0.024, 2.6 - (q.y + 8.0)); gl_Position = uCam * vec4(vW, 1.0); }`;
const CLOUD_F = `in vec3 vW; out vec4 o; uniform float uLayer; uniform sampler2D uHeight;
float puff(vec2 p) { vec2 w = vec2(uTime * 0.006, uTime * 0.0017); return texture(uNoise, p * 0.16 + w * 0.5).r * 0.55 + texture(uNoise, p * 0.41 - w * 0.6).r * 0.3 + texture(uNoise, p * 1.15 + w).r * 0.15; }
void main() {
  float k = uLayer / 5.0, d = puff(vW.xz), up = puff(vW.xz + uDir.xz * 0.16);
  float need = mix(0.24, 0.62, k), a = ramp(need, need + 0.17, d);
  vec2 t = vW.xz * 0.5 + 0.5; float ground = 0.0;
  if (t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) ground = texture(uGround, t).a >= 0.0 ? texture(uHeight, t).r * ${TALL.toFixed(3)} : 0.0;
  a *= ramp(0.0, 0.055, vW.y - ground + (d - 0.45) * 0.1);
  float dist = length(uEye - vW);
  a *= ramp(0.6, 1.5, dist);
  float light = clamp(0.38 + (d - up) * 3.4 + k * 0.42, 0.0, 1.15);
  vec3 c = mix(uShade, uCloud, light);
  c = mix(c, mix(uLow, uCloud, 0.3), ramp(3.0, 9.0, dist) * 0.8);
  o = vec4(finish(c), a * mix(0.95, 0.6, k) * ramp(12.5, 7.0, dist));
}`;

const ROPE_V = `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aS; out float vT; out float vS;
void main() {
  vec4 a = uCam * vec4(aP, 1.0), b = uCam * vec4(aN, 1.0);
  vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uSize + 1e-5);
  float w = (aS.y <= uProgress ? 2.5 : 2.2) * uPx;
  a.xy += vec2(-d.y, d.x) * aS.x * w / uSize * a.w; a.z -= 0.012 * a.w; vT = aS.y; vS = aS.x; gl_Position = a;
}`;
const ROPE_F = `in float vT; in float vS; out vec4 o;
void main() {
  float edge = ramp(1.0, 0.45, abs(vS));
  if (vT <= uProgress) { float flow = pow(0.5 + 0.5 * sin(vT * 70.0 - uTime * 2.4), 6.0); o = vec4(mix(vec3(0.98, 0.62, 0.2), vec3(1.0, 0.9, 0.62), flow), edge); }
  else o = vec4(mix(vec3(0.05, 0.09, 0.16), vec3(1.0, 0.97, 0.9), ramp(0.75, 0.4, abs(vS))), ramp(1.0, 0.6, abs(vS)) * 0.75 * step(0.45, fract(vT * 95.0)));
}`;

// kind: 0 lit member, 1 member still to fill in, 2 camp ahead, 3 camp passed, 4 the team's lead, 5 summit flag, 6 drifting snow, 7 a light just lit
const DOT_V = `layout(location=0) in vec4 aD; flat out int vK; flat out float vR;
void main() {
  vK = int(aD.w); vR = fract(float(gl_VertexID) * 0.618); vec3 p = aD.xyz;
  if (vK == 6) { p.x = mod(p.x + uTime * (0.03 + 0.03 * vR) + 1.3, 2.6) - 1.3; p.y = SEA + mod(p.y - uTime * 0.014, 1.15); p.z += 0.05 * sin(uTime * 0.4 + vR * 20.0); }
  gl_Position = uCam * vec4(p, 1.0); gl_Position.z -= 0.02 * gl_Position.w;
  float s = vK == 0 ? 17.0 : vK == 1 ? 7.0 : vK == 2 ? 13.0 : vK == 3 ? 22.0 : vK == 4 ? 44.0 : vK == 5 ? 46.0 : vK == 7 ? 150.0 : 1.4 + 1.6 * vR;
  gl_PointSize = s * uPx;
}`;
const DOT_F = `flat in int vK; flat in float vR; out vec4 o; uniform float uLit;
float tent(vec2 p, float s) { p.y += 0.3 * s; return max(-p.y, dot(vec2(abs(p.x), p.y), normalize(vec2(1.1, 0.8))) - 0.62 * s); }
void main() {
  vec2 p = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * 2.0 - 1.0; float r = length(p);
  vec3 gold = vec3(1.0, 0.68, 0.26);
  if (vK == 0) { float f = 0.88 + 0.12 * sin(uTime * (3.0 + vR * 3.0) + vR * 30.0); float c = ramp(0.34, 0.2, r); o = vec4(mix(gold, vec3(1.0, 0.96, 0.84), c), max(c, pow(max(0.0, 1.0 - r), 2.2) * 0.75 * f)); }
  else if (vK == 1) { float c = ramp(1.0, 0.7, r); o = vec4(mix(vec3(0.1, 0.16, 0.27), vec3(0.72, 0.8, 0.92), ramp(0.5, 0.75, r)), c); }
  else if (vK == 2) { float d = tent(p, 1.15); o = vec4(vec3(0.9, 0.93, 1.0), ramp(0.1, -0.06, d) * 0.62); }
  else if (vK == 3) { float d = tent(p, 0.68); o = vec4(mix(gold, vec3(1.0, 0.86, 0.55), ramp(-0.05, -0.3, d)), max(ramp(0.06, -0.05, d), pow(max(0.0, 1.0 - r), 2.0) * 0.5)); }
  else if (vK == 4) { float w = fract(uTime * 0.38); float ring = ramp(0.09, 0.0, abs(r - 0.2 - w * 0.75)) * (1.0 - w); float c = ramp(0.17, 0.11, r); o = vec4(mix(gold, vec3(1.0, 0.98, 0.9), c), max(max(c, ring * 0.7), pow(max(0.0, 1.0 - r), 3.0) * 0.8)); }
  else if (vK == 5) {
    float pole = ramp(0.05, 0.02, abs(p.x)) * step(0.0, p.y) * step(p.y, 0.94);
    float y = p.y - 0.68 + sin(p.x * 7.0 - uTime * 4.0) * 0.07 * p.x, cloth = step(0.03, p.x) * step(p.x, 0.86) * ramp(0.03, 0.0, abs(y) - 0.23 * (1.0 - p.x * 0.72));
    o = vec4(mix(vec3(0.95, 0.93, 0.88), vec3(0.93, 0.33, 0.22) * (0.9 + 0.25 * sin(p.x * 7.0 - uTime * 4.0)), cloth), max(pole, cloth));
  }
  else if (vK == 7) {
    float age = uTime - uLit; if (age < 0.0 || age > 2.4) discard;
    float k = 1.0 - pow(1.0 - age / 2.4, 3.0), rays = pow(abs(cos(atan(p.y, p.x) * 4.0)), 24.0) * ramp(k, 0.0, r);
    o = vec4(mix(gold, vec3(1.0, 0.95, 0.8), 1.0 - r), (ramp(0.1, 0.0, abs(r - k * 0.9)) * 0.8 + pow(max(0.0, 1.0 - r), 3.0) + rays * 0.6) * (1.0 - k));
  }
  else o = vec4(1.0, 1.0, 1.0, ramp(1.0, 0.2, r) * 0.4);
  if (o.a < 0.01) discard;
}`;

async function loadHeights(): Promise<{ n: number; h: Float32Array; open: Uint8Array }> {
  const file = await (await fetch("/scene/height.png")).blob();
  const image = await createImageBitmap(file, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const n = image.width, paper = document.createElement("canvas"); paper.width = paper.height = n;
  const pen = paper.getContext("2d", { willReadFrequently: true })!; pen.drawImage(image, 0, 0);
  const px = pen.getImageData(0, 0, n, n).data, h = new Float32Array(n * n), open = new Uint8Array(n * n);
  for (let k = 0; k < h.length; k++) { h[k] = ((px[k * 4]! * 16 + px[k * 4 + 1]! / 17) / 4095) * TALL; open[k] = px[k * 4 + 2]!; }
  return { n, h, open };
}

/** Tiling cloud-like noise, so shaders can read it instead of computing it. */
function noiseTexture(size: number): Uint8Array {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const sum = new Float32Array(size * size);
  for (let cells = 4, amp = 0.5; cells <= 128; cells *= 2, amp *= 0.55) {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, fy = (y / size) * cells, i = fx | 0, j = fy | 0;
      let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const i1 = (i + 1) % cells, j1 = (j + 1) % cells;
      sum[y * size + x]! += amp * mix(mix(g[j * cells + i]!, g[j * cells + i1]!, u), mix(g[j1 * cells + i]!, g[j1 * cells + i1]!, u), v);
    }
  }
  let lo = 9, hi = 0; for (const v of sum) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return Uint8Array.from(sum, (v) => ((v - lo) / (hi - lo)) * 255);
}

/** Lets the page answer a tap between two pieces of work. */
const rest = () => new Promise<void>((go) => setTimeout(go));

/** Draws until stop() is called; show() moves the group and its lights. Rejects when the device cannot do it, so the picture stays. */
export async function startMountain(canvas: HTMLCanvasElement, view: View, still: boolean, ready: () => void): Promise<Mountain> {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "low-power" });
  if (!gl) throw new Error("no webgl2");
  const { n, h, open } = await loadHeights();
  const sky = skyAt(view.minutes);
  const heightAt = (x: number, z: number) => {
    const u = Math.min(n - 1.001, Math.max(0, (x * 0.5 + 0.5) * (n - 1))), v = Math.min(n - 1.001, Math.max(0, (z * 0.5 + 0.5) * (n - 1))), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i;
    return mix(mix(h[k]!, h[k + 1]!, a), mix(h[k + n]!, h[k + n + 1]!, a), b);
  };

  await rest();
  // Slope, shadow from the sun, and openness to the sky, for every spot of ground.
  const ground = new Uint8Array(n * n * 4), cell = 2 / (n - 1), flat = Math.hypot(sky.dir[0], sky.dir[2]), climb = (sky.dir[1] / flat) * cell;
  const sx = sky.dir[0] / flat, sz = sky.dir[2] / flat;
  const shadeRow = (j: number) => { for (let i = 0; i < n; i++) {
    const k = j * n + i, gx = (h[k + (i < n - 1 ? 1 : 0)]! - h[k - (i ? 1 : 0)]!) / (2 * cell), gz = (h[k + (j < n - 1 ? n : 0)]! - h[k - (j ? n : 0)]!) / (2 * cell), l = Math.hypot(gx, gz, 1);
    let light = 1;
    for (let d = 2; d < 110 && light > 0; d += 1 + d * 0.06) {
      const x = Math.round(i + sx * d), y = Math.round(j + sz * d); if (x < 0 || y < 0 || x >= n || y >= n) break;
      const ray = h[k]! + climb * d; if (ray > TALL) break;
      light = Math.min(light, 1 - (h[y * n + x]! - ray) / (0.004 + d * cell * 0.05));
    }
    ground[k * 4] = (-gx / l * 0.5 + 0.5) * 255; ground[k * 4 + 1] = (-gz / l * 0.5 + 0.5) * 255; ground[k * 4 + 2] = Math.min(1, Math.max(0, light)) * 255; ground[k * 4 + 3] = open[k]!;
  } };
  for (let j = 0, since = performance.now(); j < n; j++) { shadeRow(j); if (performance.now() - since > 12) { await rest(); since = performance.now(); } }
  await rest();

  // The trail: switchbacks up the side that faces the camera.
  let best = 0; for (let k = 0; k < h.length; k++) if (h[k]! > h[best]!) best = k;
  const peak = [((best % n) / (n - 1)) * 2 - 1, (Math.floor(best / n) / (n - 1)) * 2 - 1] as const;
  const STEPS = 520, trail: V3[] = [];
  for (let k = 0; k <= STEPS; k++) {
    // It gains height evenly: at each bearing, stand where the slope reaches the height for that day.
    const t = k / STEPS, want = mix(SEA + 0.045, TALL * 0.985, Math.pow(t, 0.9)), a = 0.12 + Math.sin(t * Math.PI * 6.5 - 0.6) * mix(0.62, 0.34, t);
    let r = 0.8; while (r > 0 && heightAt(peak[0] + Math.sin(a) * r, peak[1] + Math.cos(a) * r) < want) r -= 0.003;
    trail.push([Math.max(0, r), a, 0]);
  }
  const calm = (part: 0 | 1, passes: number) => { for (let pass = 0; pass < passes; pass++) for (let k = 1; k < STEPS; k++) trail[k]![part] = (trail[k - 1]![part] + trail[k]![part] * 2 + trail[k + 1]![part]) / 4; };
  calm(0, 160);
  for (const p of trail) { const x = peak[0] + Math.sin(p[1]) * p[0], z = peak[1] + Math.cos(p[1]) * p[0]; p[0] = x; p[1] = heightAt(x, z) + 0.008; p[2] = z; }
  // The rope is pulled tight, so it bridges small gaps but never runs under the snow.
  for (let turnNo = 0; turnNo < 4; turnNo++) { calm(1, 25); for (const p of trail) p[1] = Math.max(p[1], heightAt(p[0], p[2]) + 0.006); }
  // Even spacing: every day is the same length of rope.
  const reach = [0]; for (let k = 1; k <= STEPS; k++) reach.push(reach[k - 1]! + Math.hypot(...trail[k]!.map((v, i) => v - trail[k - 1]![i]!)));
  const uneven = trail.slice();
  for (let k = 0, i = 0; k <= STEPS; k++) { const d = (k / STEPS) * reach[STEPS]!; while (i < STEPS - 1 && reach[i + 1]! < d) i++; trail[k] = mix3(uneven[i]!, uneven[i + 1]!, (d - reach[i]!) / Math.max(1e-6, reach[i + 1]! - reach[i]!)); }
  const along = (t: number) => { const f = Math.min(1, Math.max(0, t)) * STEPS, i = Math.min(STEPS - 1, f | 0); return mix3(trail[i]!, trail[i + 1]!, f - i); };
  const day = (p: number) => APPROACH + (1 - APPROACH) * p;
  let lead = day(Math.min(1, view.progress));

  const program = (v: string, f: string) => {
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, HEAD + (type === gl.FRAGMENT_SHADER ? PAINT : "") + text); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`shader: ${gl.getAttachedShaders(p)?.map((s) => gl.getShaderInfoLog(s)).join(" ")} ${gl.getProgramInfoLog(p)}`);
    const seen = new Map<string, WebGLUniformLocation | null>();
    return { p, at: (name: string) => { if (!seen.has(name)) seen.set(name, gl.getUniformLocation(p, name)); return seen.get(name)!; } };
  };
  const mesh = (data: Float32Array, sizes: number[], index?: Uint32Array) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const stride = sizes.reduce((a, b) => a + b, 0) * 4; let off = 0;
    sizes.forEach((s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, stride, off); off += s * 4; });
    if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
    return vao;
  };
  const texture = (unitNo: number, size: number, data: Uint8Array, four: boolean, wrap: number) => {
    gl.activeTexture(gl.TEXTURE0 + unitNo); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, four ? gl.RGBA8 : gl.R8, size, size, 0, four ? gl.RGBA : gl.RED, gl.UNSIGNED_BYTE, data); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  };
  const noise = noiseTexture(256); await rest();
  texture(0, n, ground, true, gl.CLAMP_TO_EDGE);
  texture(1, 256, noise, false, gl.REPEAT);
  texture(2, n, Uint8Array.from(h, (v) => (v / TALL) * 255), false, gl.CLAMP_TO_EDGE);

  const heights = new Float32Array(GRID * GRID), index = new Uint32Array((GRID - 1) * (GRID - 1) * 6);
  for (let j = 0, q = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const k = j * GRID + i; heights[k] = heightAt((i / (GRID - 1)) * 2 - 1, (j / (GRID - 1)) * 2 - 1);
    if (i < GRID - 1 && j < GRID - 1) { index.set([k, k + GRID, k + 1, k + 1, k + GRID, k + GRID + 1], q); q += 6; }
  }
  const ropeData: number[] = [];
  trail.forEach((p, k) => { const a = k < STEPS ? p : trail[k - 1]!, b = k < STEPS ? trail[k + 1]! : p; const ahead: V3 = [p[0] + b[0] - a[0], p[1] + b[1] - a[1], p[2] + b[2] - a[2]]; for (const side of [-1, 1]) ropeData.push(...p, ...ahead, side, k / STEPS); });
  // Everything on the rope, and whether the last lit light has just come on.
  let fire = along(lead);
  const place = (view: Omit<View, "minutes">, lit: boolean) => {
    const dots: number[] = [];
    for (let c = 1; c < CAMPS; c++) { const p = along(day(c / CAMPS)); dots.push(p[0], p[1] + 0.012, p[2], view.progress >= c / CAMPS ? 3 : 2); }
    // Everyone follows the lead on one rope: lit once their entry for the day is in.
    const gap = Math.min(0.0135, (APPROACH * 0.92) / Math.max(1, view.lights.length));
    [...view.lights].sort((a, b) => Number(b) - Number(a)).forEach((on, i) => { const p = along(lead - gap * (i + 1)); dots.push(p[0], p[1] + 0.006, p[2], on ? 0 : 1); });
    if (lit) { const p = along(lead - gap * view.lights.filter(Boolean).length); dots.push(p[0], p[1] + 0.006, p[2], 7); }
    dots.push(fire[0], fire[1] + 0.008, fire[2], 4);
    const summit = along(1); dots.push(summit[0], summit[1] - 0.004, summit[2], 5);
    let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) dots.push(rnd() * 2.6 - 1.3, rnd() * 1.15, rnd() * 1.6 - 0.2, 6);
    return new Float32Array(dots);
  };
  let dots = place(view, false), litAt = -9;

  const land = mesh(heights, [1], index), rope = mesh(new Float32Array(ropeData), [3, 3, 2]), none = gl.createVertexArray();
  let points = mesh(dots, [4]);
  const P = { sky: program(SKY_V, SKY_F), land: program(LAND_V, LAND_F), cloud: program(CLOUD_V, CLOUD_F), rope: program(ROPE_V, ROPE_F), dot: program(DOT_V, DOT_F) };

  let ratio = Math.min(window.devicePixelRatio || 1, 2), turn = 0, speed = 0, held = false, stopped = false, frame = 0, shown = false;
  function draw(time: number) {
    const w = Math.max(1, Math.round(canvas.clientWidth * ratio)), t = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== w || canvas.height !== t) { canvas.width = w; canvas.height = t; }
    const aspect = w / t, angle = 0.1 + Math.sin(time * 0.11) * 0.13 + turn;
    const away = 3.05, eye: V3 = [Math.sin(angle) * away, 0.74 + Math.sin(time * 0.17) * 0.012, Math.cos(angle) * away];
    const fwd = unit([-eye[0], 0.5 - eye[1], -eye[2]]), right = unit([-fwd[2], 0, fwd[0]]);
    const up: V3 = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
    // A narrow screen sees the whole mountain; the summit sits a little right of and below the title.
    const ty = Math.max(0.235, 0.27 / aspect), tx = ty * aspect, ox = 0.1, oy = -0.13, near = 0.3, farther = 20;
    const e = (v: V3) => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]);
    const rows = [[...right, e(right)].map((v) => v / tx), [...up, e(up)].map((v) => v / ty), [...fwd, e(fwd)]];
    const cam = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      const z = rows[2]![c]!;
      cam[c * 4] = rows[0]![c]! + ox * z; cam[c * 4 + 1] = rows[1]![c]! + oy * z;
      cam[c * 4 + 2] = (z * (farther + near)) / (farther - near) - (c === 3 ? (2 * farther * near) / (farther - near) : 0); cam[c * 4 + 3] = z;
    }
    const use = (q: ReturnType<typeof program>) => {
      gl!.useProgram(q.p); gl!.uniformMatrix4fv(q.at("uCam"), false, cam); gl!.uniform1i(q.at("uGround"), 0); gl!.uniform1i(q.at("uNoise"), 1); gl!.uniform1i(q.at("uHeight"), 2);
      for (const [name, v] of [["uEye", eye], ["uTop", sky.top], ["uLow", sky.low], ["uSun", sky.sun], ["uDir", sky.dir], ["uFill", sky.fill], ["uCloud", sky.cloud], ["uShade", sky.shade], ["uFire", [fire[0], fire[1] + 0.03, fire[2]]]] as [string, V3][]) gl!.uniform3fv(q.at(name), v);
      gl!.uniform1f(q.at("uTime"), time); gl!.uniform1f(q.at("uStars"), sky.stars); gl!.uniform1f(q.at("uProgress"), lead); gl!.uniform1f(q.at("uPx"), ratio); gl!.uniform2f(q.at("uSize"), w, t);
    };
    gl!.viewport(0, 0, w, t); gl!.clear(gl!.DEPTH_BUFFER_BIT); gl!.blendFunc(gl!.SRC_ALPHA, gl!.ONE_MINUS_SRC_ALPHA);
    gl!.disable(gl!.BLEND); gl!.enable(gl!.DEPTH_TEST); gl!.depthFunc(gl!.LEQUAL); gl!.depthMask(true);
    use(P.land); gl!.bindVertexArray(land); gl!.drawElements(gl!.TRIANGLES, index.length, gl!.UNSIGNED_INT, 0);
    gl!.depthMask(false);
    use(P.sky); gl!.uniform3fv(P.sky.at("uRight"), right); gl!.uniform3fv(P.sky.at("uUp"), up); gl!.uniform3fv(P.sky.at("uFwd"), fwd); gl!.uniform4f(P.sky.at("uLens"), tx, ty, ox, oy);
    gl!.bindVertexArray(none); gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    gl!.enable(gl!.BLEND);
    use(P.cloud); for (let l = 0; l < 6; l++) { gl!.uniform1f(P.cloud.at("uLayer"), l); gl!.drawArrays(gl!.TRIANGLES, 0, 3); }
    use(P.rope); gl!.bindVertexArray(rope); gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, ropeData.length / 8);
    use(P.dot); gl!.uniform1f(P.dot.at("uLit"), litAt); gl!.bindVertexArray(points); gl!.drawArrays(gl!.POINTS, 0, dots.length / 4);
    if (!shown) { shown = true; ready(); }
  }

  // 30 frames a second is plenty for clouds, and nothing runs while the mountain is out of sight.
  let last = 0, clock = 0, slow = 0, stalls = 0, visible = true, dragX = 0;
  const loop = (now: number) => {
    frame = 0; if (stopped || !visible || document.hidden) return;
    frame = requestAnimationFrame(loop);
    const gapMs = now - last; if (gapMs < 31) return;
    last = now; const dt = Math.min(gapMs, 100) / 1000; clock += dt;
    if (!held) { turn += speed * dt; speed *= Math.exp(-dt * 2.5); turn *= Math.exp(-dt * 0.22); }
    draw(clock);
    // A phone that cannot keep up gets fewer pixels, not a stutter.
    slow = gapMs > 48 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 12 && ratio > 1) { ratio = Math.max(1, ratio * 0.75); slow = 0; }
    // One without a graphics chip would freeze the page: keep the last frame and stop moving.
    stalls = gapMs > 250 ? stalls + 1 : 0;
    if (stalls === 3) { cancelAnimationFrame(frame); frame = 0; still = true; }
  };
  const wake = () => { if (!still && !stopped && visible && !document.hidden && !frame) { last = performance.now(); frame = requestAnimationFrame(loop); } };
  const seen = new IntersectionObserver(([e]) => { visible = e!.isIntersecting; wake(); }); seen.observe(canvas);
  const resize = new ResizeObserver(() => { if (still && !stopped) draw(0); }); resize.observe(canvas);
  const down = (e: PointerEvent) => { held = true; dragX = e.clientX; speed = 0; canvas.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => { if (!held) return; const d = (e.clientX - dragX) * -0.0065; dragX = e.clientX; turn = Math.min(1.5, Math.max(-1.5, turn + d)); speed = d * 24; if (still) draw(0); };
  const free = () => { held = false; };
  canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerup", free); canvas.addEventListener("pointercancel", free);
  document.addEventListener("visibilitychange", wake);
  draw(0); wake();
  let lights = view.lights.filter(Boolean).length;
  const show: Mountain["show"] = (next) => {
    const now = next.lights.filter(Boolean).length;
    lead = day(Math.min(1, next.progress)); fire = along(lead);
    if (now === lights + 1 && !still) litAt = clock + 0.5;
    dots = place(next, now === lights + 1); lights = now;
    gl.deleteVertexArray(points); points = mesh(dots, [4]);
    if (still) draw(clock);
  };
  const stop = () => {
    stopped = true; cancelAnimationFrame(frame); seen.disconnect(); resize.disconnect(); document.removeEventListener("visibilitychange", wake);
    canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerup", free); canvas.removeEventListener("pointercancel", free);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  return { stop, show };
}

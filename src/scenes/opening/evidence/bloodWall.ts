import * as THREE from 'three';
import { frameSize } from '../../../core/stage';
import { t } from '../../../i18n';
import { everyFrame, loadImg, rng, nextFrameAdd, type ShotCtx } from './assets';

const MW = 1600; // blood map size (16:9)
const MH = 900;

interface BloodMap {
  canvas: HTMLCanvasElement; // R density · G height (blurred) · B wetness
  drips: { x: number; y: number }[]; // uv origins (y up), at the foot of chosen strokes
}

let prepared: Promise<BloodMap> | null = null;

/** Builds the blood map ahead of time (fonts must be ready); cheap to call repeatedly. */
export function prepareBloodWall(): Promise<BloodMap> {
  prepared ??= buildMap();
  return prepared;
}

/**
 * Paints the sentence as a finger would: each glyph stroked thick with its own
 * pressure, slant and baseline; a drag smear trailing in the writing direction;
 * fingertip presses where strokes begin; a smeared hand print after the last word.
 */
async function buildMap(): Promise<BloodMap> {
  const text = t('op.wall');
  const family = '"Nanum Pen Script", "Noto Serif KR", cursive';
  try {
    await Promise.race([document.fonts.load(`160px ${family}`, text), new Promise((r) => setTimeout(r, 2500))]);
  } catch {
    /* fall back to whatever font is there */
  }
  const r = rng(1985);
  const dens = canvas2d();
  const wet = canvas2d();
  const d = dens.getContext('2d')!;
  const w = wet.getContext('2d')!;
  for (const g of [d, w]) {
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.textBaseline = 'alphabetic';
  }

  // fit the line to ~80% of the width
  let size = 190;
  d.font = `${size}px ${family}`;
  const glyphs = [...text];
  const advance = (ch: string) => d.measureText(ch).width * 1.04;
  const total = glyphs.reduce((s, ch) => s + advance(ch), 0);
  size *= Math.min(1.25, (MW * 0.8) / total);
  d.font = w.font = `${size}px ${family}`;
  let x = (MW - glyphs.reduce((s, ch) => s + advance(ch), 0)) / 2;
  const base = MH * 0.56;
  const boxes: { cx: number; x0: number; x1: number }[] = [];

  glyphs.forEach((ch, i) => {
    const adv = advance(ch);
    if (ch.trim()) {
      const by = base + (r() - 0.5) * 16 + i * 1.6; // the line sags slightly to the right
      const rot = ((r() - 0.5) * 7 * Math.PI) / 180;
      const sc = 0.94 + r() * 0.14;
      const press = 0.72 + r() * 0.28; // how much blood was on the finger
      const lw = size * (0.03 + r() * 0.03); // a fingertip, not a brush
      const wetness = Math.min(1, 0.15 + (i / glyphs.length) * 0.95 + (r() - 0.5) * 0.3); // later words still wet
      const draw = (g: CanvasRenderingContext2D, a: number, ox = 0, oy = 0, lwk = 1) => {
        g.save();
        g.translate(x + adv / 2 + ox, by + oy);
        g.rotate(rot);
        g.scale(sc, sc);
        g.globalAlpha = a;
        g.lineWidth = lw * lwk;
        g.strokeText(ch, -adv / 2, 0);
        g.fillText(ch, -adv / 2, 0);
        g.restore();
      };
      d.fillStyle = d.strokeStyle = '#fff';
      w.fillStyle = w.strokeStyle = '#fff';
      // drag smear: the finger keeps moving right and slightly down
      for (let k = 6; k >= 1; k--) draw(d, 0.05 * press, k * 3.2, k * 1.3, 1.25);
      draw(d, press);
      // thinner second pass where the finger ran dry
      if (r() < 0.5) draw(d, 0.35, (r() - 0.5) * 4, (r() - 0.5) * 4, 0.45);
      draw(w, wetness);
      // fingertip press at the start of the glyph
      blob(d, x + adv * 0.2, by - size * (0.35 + r() * 0.3), size * 0.06, press * 0.7, r);
      boxes.push({ cx: x + adv / 2, x0: x, x1: x + adv });
    } else boxes.push({ cx: x + adv / 2, x0: x, x1: x + adv });
    x += adv;
  });

  // a hand that steadied itself on the wall after the last word, then slid down
  const hx = Math.min(MW - 140, x + size * 0.35);
  const hy = base - size * 0.15;
  for (let k = 0; k < 14; k++) blob(d, hx + (r() - 0.5) * 16, hy + k * 7, size * 0.3, 0.05, r); // palm smear
  for (let f = 0; f < 4; f++) {
    const fx = hx - size * 0.24 + f * size * 0.15;
    const fy = hy - size * (0.62 - Math.abs(f - 1.4) * 0.08);
    for (let k = 0; k < 10; k++) blob(d, fx + (r() - 0.5) * 3, fy + k * 9, size * 0.055, 0.09 + (k < 3 ? 0.12 : 0), r);
  }
  blob(w, hx, hy, size * 0.35, 0.25, r);
  // a few flecks
  for (let k = 0; k < 26; k++) {
    const above = r() < 0.6;
    const fy = above ? base - size * (0.85 + r() * 0.3) : base + size * (0.5 + r() * 0.4);
    blob(d, MW * 0.15 + r() * MW * 0.7, fy, 1 + r() * 3.5, 0.5 + r() * 0.5, r);
  }

  // pack: R = density, G = blurred density (height), B = wetness
  const blur = canvas2d();
  const bg = blur.getContext('2d')!;
  bg.filter = 'blur(7px)';
  bg.drawImage(dens, 0, 0);
  const out = canvas2d();
  const og = out.getContext('2d', { willReadFrequently: true })!;
  const id = og.createImageData(MW, MH);
  const D = d.getImageData(0, 0, MW, MH).data;
  const B = bg.getImageData(0, 0, MW, MH).data;
  const Wt = w.getImageData(0, 0, MW, MH).data;
  for (let i = 0; i < id.data.length; i += 4) {
    id.data[i] = D[i + 3];
    id.data[i + 1] = B[i + 3];
    id.data[i + 2] = Wt[i + 3];
    id.data[i + 3] = 255;
  }
  og.putImageData(id, 0, 0);

  // drips start at the lowest wet stroke under two chosen glyphs ("묻", "둬" in Korean)
  const pick = [Math.floor(glyphs.length * 0.68), glyphs.length - 1].map((i) => boxes[Math.min(boxes.length - 1, i)]);
  const drips = pick.map((b, j) => lowestStroke(D, b.cx + (j ? -0.12 : 0.08) * (b.x1 - b.x0), Math.round(base - size * 0.8), Math.round(base + size * 0.42)));
  return { canvas: out, drips };
}

function canvas2d(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = MW;
  c.height = MH;
  return c;
}

function blob(g: CanvasRenderingContext2D, x: number, y: number, rad: number, a: number, r: () => number): void {
  g.save();
  g.globalAlpha = a;
  g.fillStyle = '#fff';
  g.beginPath();
  g.ellipse(x, y, rad * (0.8 + r() * 0.4), rad * (0.8 + r() * 0.5), r() * Math.PI, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** The lowest dense pixel in the column at x (searching a few columns around it), as uv. */
function lowestStroke(alpha: Uint8ClampedArray, x: number, yMin: number, yMax: number): { x: number; y: number } {
  let best: { x: number; y: number } | null = null;
  for (let dx = -10; dx <= 10; dx += 2) {
    const cx = Math.round(Math.min(MW - 1, Math.max(0, x + dx)));
    for (let y = Math.min(MH - 1, yMax); y > yMin; y--) {
      if (alpha[(y * MW + cx) * 4 + 3] > 200) {
        const uvY = 1 - y / MH + 0.018; // start inside the stroke, so the run leaves from it
        if (!best || uvY < best.y) best = { x: cx / MW, y: uvY };
        break;
      }
    }
  }
  return best ?? { x: x / MW, y: 0.42 };
}

// ------------------------------------------------------------------ shader

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uWall;
uniform sampler2D uMask;
uniform vec2 uTexel;
uniform vec3 uLight;     // xy in uv, z = height above the wall
uniform float uSpot;     // beam radius (uv, aspect-corrected)
uniform float uAmb;
uniform float uFade;
uniform float uTime;
uniform vec4 uDrip[2];   // x, y (uv, y up), max length, half width
uniform float uDripAt[2];
const float ASPECT = 1.7778;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

// blood density / height / wetness at uv, drips included
vec3 blood(vec2 uv) {
  vec3 m = texture2D(uMask, uv).rgb;
  for (int i = 0; i < 2; i++) {
    vec4 d = uDrip[i];
    float t = max(0.0, uTime - uDripAt[i]);
    float len = d.z * (1.0 - exp(-t * 0.45)) * step(0.001, t);
    float dy = d.y - uv.y;
    float wob = sin(dy * 55.0 + float(i) * 3.0) * 0.0012;
    float dx = abs(uv.x - d.x - wob) * ASPECT;
    if (dy > -0.01 && dy < len + 0.012) {
      float k = clamp(dy / max(len, 1e-4), 0.0, 1.0);
      float wdt = d.w * mix(1.0, 0.55, k);
      float body = (1.0 - smoothstep(wdt * 0.55, wdt, dx)) * step(0.0, dy) * step(dy, len);
      float tip = 1.0 - smoothstep(d.w * 0.6, d.w * 1.15, length(vec2(dx, (uv.y - (d.y - len)) * 1.4)));
      float c = max(body, tip * step(0.002, len));
      m = max(m, vec3(c, c * 0.85, c));
    }
  }
  return m;
}

void main() {
  vec2 uv = vUv;
  vec3 wall = texture2D(uWall, uv).rgb;
  float wh = lum(wall);
  vec3 b = blood(uv);
  float n = noise(uv * vec2(260.0, 146.0)) * 0.6 + noise(uv * vec2(40.0, 22.0)) * 0.4;
  // finger drag: fine streaks along the writing direction thin the blood unevenly
  float streak = noise(vec2(uv.x * 38.0, uv.y * 820.0)) * 0.7 + noise(vec2(uv.x * 9.0, uv.y * 300.0)) * 0.3;
  float dens = b.r * mix(0.45, 1.05, streak);
  // blood soaks into the recesses and skips the tops of the bumps
  float cov = smoothstep(0.22, 0.62, dens + (n - 0.5) * 0.26 - (wh - 0.45) * 0.35);
  float thick = smoothstep(0.45, 0.95, dens * b.g * 1.4); // where it pooled
  float rim = smoothstep(0.05, 0.3, b.r) * (1.0 - smoothstep(0.35, 0.85, b.g)); // dried darker at the edges

  // surface normal: a thin film over the plaster relief
  float hx = blood(uv + vec2(uTexel.x * 2.0, 0.0)).g - blood(uv - vec2(uTexel.x * 2.0, 0.0)).g;
  float hy = blood(uv + vec2(0.0, uTexel.y * 2.0)).g - blood(uv - vec2(0.0, uTexel.y * 2.0)).g;
  float wx = lum(texture2D(uWall, uv + vec2(uTexel.x, 0.0)).rgb) - lum(texture2D(uWall, uv - vec2(uTexel.x, 0.0)).rgb);
  float wy = lum(texture2D(uWall, uv + vec2(0.0, uTexel.y)).rgb) - lum(texture2D(uWall, uv - vec2(0.0, uTexel.y)).rgb);
  vec3 N = normalize(vec3(-(hx * 0.9 * cov + wx * 2.4), -(hy * 0.9 * cov + wy * 2.4), 1.0));

  vec3 P = vec3(uv.x * ASPECT, uv.y, 0.0);
  vec3 Lp = vec3(uLight.x * ASPECT, uLight.y, uLight.z);
  vec3 L = Lp - P;
  float dist = length(L);
  L /= dist;
  float spot = 1.0 - smoothstep(uSpot * 0.35, uSpot, length(P.xy - Lp.xy));
  float atten = spot / (1.0 + dist * dist * 2.5);
  float diff = max(dot(N, L), 0.0);
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float wet = b.b * cov * thick;
  float spec = pow(max(dot(N, H), 0.0), mix(10.0, 70.0, wet)) * mix(0.0, 0.55, wet);

  vec3 dry = vec3(0.10, 0.045, 0.036);   // oxidised, almost brown-black
  vec3 fresh = vec3(0.22, 0.03, 0.03);   // still wet: deep red, never bright
  vec3 bc = mix(dry, fresh, clamp(b.b, 0.0, 1.0));
  bc *= mix(1.0, 0.6, rim);
  // thin smears stain the plaster (its texture shows through); thick strokes cover it
  vec3 stain = wall * mix(vec3(0.62, 0.3, 0.27), vec3(0.75, 0.22, 0.2), b.b);
  vec3 film = mix(stain, bc, thick);
  vec3 albedo = mix(wall, film, cov);

  vec3 col = albedo * (uAmb + diff * atten * 2.6) + spec * atten * vec3(1.0, 0.86, 0.8);
  // cold grey-teal in the dark, a touch of grain
  col = mix(col, col * vec3(0.82, 0.98, 1.0), 0.35);
  col += (hash(uv * 900.0 + uTime) - 0.5) * 0.02;
  vec2 q = uv - 0.5;
  col *= 1.0 - dot(q, q) * 1.1;
  gl_FragColor = vec4(max(col, 0.0) * uFade, 1.0);
}
`;

/**
 * BLOOD WRITING — the sentence on the wall, lit by a slow torch beam that finds
 * it word by word; only two strokes are still wet enough to run.
 */
export async function bloodWallShot(ctx: ShotCtx, layer: HTMLElement, t0: number, t1: number): Promise<void> {
  const map = await prepareBloodWall();
  const wallImg = await loadImg('wall');
  const { w, h } = frameSize();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
  } catch {
    renderer = null;
  }
  if (!renderer || !wallImg) {
    layer.append(fallback2d(map, wallImg));
    nextFrameAdd(layer, 'is-on');
    await ctx.until(t1);
    return;
  }

  renderer.setPixelRatio(dpr);
  renderer.setSize(Math.round(w), Math.round(h), false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the shader works in display values
  const cnv = renderer.domElement;
  cnv.className = 'ev-wall-gl';
  layer.append(cnv);

  const wallTex = new THREE.Texture(wallImg);
  wallTex.colorSpace = THREE.NoColorSpace;
  wallTex.needsUpdate = true;
  const maskTex = new THREE.CanvasTexture(map.canvas);
  maskTex.colorSpace = THREE.NoColorSpace;

  const drips = map.drips;
  const uniforms = {
    uWall: { value: wallTex },
    uMask: { value: maskTex },
    uTexel: { value: new THREE.Vector2(1 / MW, 1 / MH) },
    uLight: { value: new THREE.Vector3(-0.2, 0.5, 0.32) },
    uSpot: { value: 0.42 },
    uAmb: { value: 0.035 },
    uFade: { value: 0 },
    uTime: { value: 0 },
    uDrip: {
      value: [
        new THREE.Vector4(drips[0].x, drips[0].y, 0.12, 0.0062),
        new THREE.Vector4(drips[1].x, drips[1].y, 0.21, 0.0075),
      ],
    },
    uDripAt: { value: [2.6, 4.1] },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.Camera();

  const dur = t1 - t0;
  const stop = everyFrame(() => {
    const s = Math.max(0, ctx.now() - t0);
    uniforms.uTime.value = s;
    // a handheld torch reads the line left to right (0–4.8 s), then steps back to the middle
    // and widens, so the whole sentence is seen once before the cut
    const smooth = (a: number, b: number) => {
      const k = Math.min(1, Math.max(0, (s - a) / (b - a)));
      return k * k * (3 - 2 * k);
    };
    const read = smooth(0, 4.8);
    const back = smooth(4.8, 6.6);
    const shake = Math.sin(s * 2.3) * 0.012 + Math.sin(s * 5.1) * 0.006;
    const lx = -0.08 + read * 0.94;
    uniforms.uLight.value.set(lx + (0.5 - lx) * back + shake, 0.53 + Math.sin(s * 1.7) * 0.025, 0.3 + back * 0.32);
    uniforms.uSpot.value = 0.42 + back * 0.68;
    uniforms.uAmb.value = 0.03 + back * 0.03;
    uniforms.uFade.value = Math.min(1, s / 0.8) * Math.min(1, Math.max(0, (dur - s) / 0.7));
    renderer!.render(scene, cam);
  });
  nextFrameAdd(layer, 'is-on');
  try {
    await ctx.until(t1);
  } finally {
    stop();
    mat.dispose();
    quad.geometry.dispose();
    wallTex.dispose();
    maskTex.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    cnv.remove();
  }
}

/** Without WebGL: the same blood map tinted onto the wall photo in 2D, dimly lit. */
function fallback2d(map: BloodMap, wall: HTMLImageElement | null): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = MW;
  c.height = MH;
  c.className = 'ev-wall-gl ev-wall-2d';
  const g = c.getContext('2d')!;
  g.fillStyle = '#1b1d1c';
  g.fillRect(0, 0, MW, MH);
  if (wall) g.drawImage(wall, 0, 0, MW, MH);
  const tint = document.createElement('canvas');
  tint.width = MW;
  tint.height = MH;
  const tg = tint.getContext('2d')!;
  const src = map.canvas.getContext('2d')!.getImageData(0, 0, MW, MH).data;
  const id = tg.createImageData(MW, MH);
  for (let i = 0; i < src.length; i += 4) {
    const wet = src[i + 2] / 255;
    id.data[i] = 50 + 45 * wet;
    id.data[i + 1] = 10;
    id.data[i + 2] = 10;
    id.data[i + 3] = src[i] * 0.9;
  }
  tg.putImageData(id, 0, 0);
  g.drawImage(tint, 0, 0);
  const v = g.createRadialGradient(MW / 2, MH / 2, MH * 0.2, MW / 2, MH / 2, MW * 0.65);
  v.addColorStop(0, 'rgba(0,0,0,0.35)');
  v.addColorStop(1, 'rgba(0,0,0,0.92)');
  g.fillStyle = v;
  g.fillRect(0, 0, MW, MH);
  return c;
}

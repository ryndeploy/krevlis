import * as THREE from 'three';
import { frameSize } from '../../../core/stage';
import { t } from '../../../i18n';
import { blob, loadFingerFont, paintFingerLine } from '../../../render/fingerBlood';
import { everyFrame, loadImg, rng, nextFrameAdd, type ShotCtx } from './assets';

const MW = 1600; // blood map size (16:9)
const MH = 900;

interface BloodMap {
  canvas: HTMLCanvasElement; // R density · G height (blurred) · B wetness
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
  await loadFingerFont(text);
  const r = rng(1985);
  const dens = canvas2d();
  const wet = canvas2d();
  const d = dens.getContext('2d')!;
  const w = wet.getContext('2d')!;
  const base = MH * 0.56;
  const { size, glyphs } = paintFingerLine(d, { text, width: MW, baseY: base, fill: 0.8, r, wet: w });
  const x = glyphs[glyphs.length - 1]?.x1 ?? MW * 0.9;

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
    const fy = base - size * (0.85 + r() * 0.3); // above the line only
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

return { canvas: out };
}

function canvas2d(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = MW;
  c.height = MH;
  return c;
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
const float ASPECT = 1.7778;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

// blood density / height / wetness at uv
vec3 blood(vec2 uv) {
  return texture2D(uMask, uv).rgb;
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
 * it word by word.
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

  const uniforms = {
    uWall: { value: wallTex },
    uMask: { value: maskTex },
    uTexel: { value: new THREE.Vector2(1 / MW, 1 / MH) },
    uLight: { value: new THREE.Vector3(-0.2, 0.5, 0.32) },
    uSpot: { value: 0.42 },
    uAmb: { value: 0.035 },
    uFade: { value: 0 },
    uTime: { value: 0 },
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

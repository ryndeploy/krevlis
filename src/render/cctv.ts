import * as THREE from 'three';
import { DESIGN_ASPECT, STAGE_RESIZE, frameSize } from '../core/stage';
import type { Settings } from '../systems/settings';

/**
 * The one WebGL renderer of the game and its CCTV post process.
 *
 * Every 3D view (title corridor, opening, chapters) renders through this: the
 * scene goes into an offscreen HDR target, then a full-screen pass applies the
 * CCTV look. Views only swap the scene/camera and the post "profile".
 */

const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/**
 * CCTV-style post process: line jitter, chromatic offset, desaturation with a
 * teal shadow tint, scanlines, a slow rolling bar, film grain, vignette, plus a
 * faint lens barrel and camera shake for first-person play.
 */
const POST_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uGlitch;
uniform float uBrightness;
uniform float uDim;
uniform float uGrain;
uniform vec2 uRes;
uniform float uWobble;
uniform float uDistort;
uniform vec2 uShake;
uniform float uCa;
uniform float uDesat;
uniform float uScan;
uniform float uRoll;
uniform float uVignette;
uniform float uExposure;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec3 sampleCol(vec2 uv, vec2 dir, float ca) {
  return vec3(
    texture2D(tDiffuse, uv + dir * ca).r,
    texture2D(tDiffuse, uv).g,
    texture2D(tDiffuse, uv - dir * ca).b
  );
}

void main() {
  vec2 uv = vUv;
  float t = uTime;

  // faint lens barrel (0 on the title)
  vec2 c = uv - 0.5;
  uv = 0.5 + c * (1.0 + uDistort * dot(c, c)) / (1.0 + uDistort * 0.25);
  uv += uShake;

  // constant micro wobble, like an old tape transport
  uv.x += (hash(vec2(floor(uv.y * 360.0), floor(t * 24.0))) - 0.5) * 0.0007 * uWobble;

  // glitch: horizontal band tearing
  float bandId = floor(uv.y * 28.0);
  float bandOn = step(0.72, hash(vec2(bandId, floor(t * 22.0))));
  uv.x += (hash(vec2(bandId, floor(t * 50.0))) - 0.5) * 0.06 * uGlitch * bandOn;
  uv.y += (hash(vec2(floor(t * 30.0), 3.0)) - 0.5) * 0.01 * uGlitch;

  vec2 dir = uv - 0.5;
  float ca = uCa + 0.012 * uGlitch;
  vec3 col = sampleCol(uv, dir, ca) * uExposure;

  // simple filmic curve, values are linear here
  col = col / (1.0 + col) * 1.2;
  col = pow(col, vec3(1.12));

  // desaturate and push shadows toward a murky teal
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(l), uDesat);
  vec3 tealShadow = vec3(0.78, 0.98, 1.02);
  col *= mix(tealShadow, vec3(1.0), smoothstep(0.0, 0.6, l));

  col *= uBrightness * uDim;

  // scanlines (resolution independent)
  float scan = (1.0 - uScan) + uScan * sin(vUv.y * uRes.y * 1.6);
  col *= scan;

  // slow rolling bar
  float rb = fract(vUv.y * 0.6 - t * 0.035);
  col *= 1.0 - uRoll * exp(-pow((rb - 0.5) * 14.0, 2.0));

  // grain
  float g = hash(vUv * uRes + fract(t * 13.37) * 100.0) - 0.5;
  col += g * uGrain * uDim * (0.6 + 0.4 * (1.0 - l));

  // glitch: blocky dropouts
  vec2 blk = floor(vUv * vec2(24.0, 14.0));
  float drop = step(0.993, hash(blk + floor(t * 18.0))) * step(0.6, uGlitch);
  col = mix(col, col * 0.35 + vec3(hash(blk + t)) * 0.05, drop);

  // vignette
  float v = smoothstep(1.05, 0.25, length(dir * vec2(1.25, 1.0)));
  col *= mix(uVignette, 1.0, v);

  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(col, 1.0);
}
`;

/** How strongly the CCTV look is applied. The title uses the defaults. */
export interface PostProfile {
  /** Grain at quality low / higher. */
  grainLow: number;
  grain: number;
  wobble: number;
  distort: number;
  ca: number;
  desat: number;
  scan: number;
  roll: number;
  vignette: number;
  exposure: number;
}

export const TITLE_PROFILE: PostProfile = {
  grainLow: 0.022,
  grain: 0.028,
  wobble: 1,
  distort: 0,
  ca: 0.0016,
  desat: 0.82,
  scan: 0.045,
  roll: 0.06,
  vignette: 0.25,
  exposure: 1,
};

/** First-person play: same look, lighter so the scene can be read. */
export const PLAY_PROFILE: PostProfile = {
  // dark rooms make grain read much stronger than on the title; keep it faint
  grainLow: 0.006,
  grain: 0.008,
  wobble: 0.5,
  distort: 0.06,
  ca: 0.0011,
  desat: 0.74,
  scan: 0.025,
  roll: 0.03,
  vignette: 0.38,
  exposure: 1,
};

export type FrameFn = (dt: number, t: number) => void;

export class CctvView {
  readonly renderer: THREE.WebGLRenderer;
  private target!: THREE.WebGLRenderTarget;
  private postScene = new THREE.Scene();
  private postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private post: THREE.ShaderMaterial;
  private cameras = new Set<THREE.PerspectiveCamera>();
  private profile: PostProfile = TITLE_PROFILE;
  private quality: Settings['graphics']['quality'] = 'high';
  private renderScale = 1;
  private pixelCap = 2;
  private msaa = 4;
  private frameInterval = 0;
  private lastFrame = 0;
  private prevNow = 0;
  private elapsed = 0;
  private glitchUntil = 0;
  private glitchAmount = 0;
  private dimTarget = 1;
  private onFrame: FrameFn | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x050607);
    const p = this.profile;
    this.post = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uGlitch: { value: 0 },
        uBrightness: { value: 1 },
        uDim: { value: 1 },
        uGrain: { value: p.grain },
        uRes: { value: new THREE.Vector2(1920, 1080) },
        uWobble: { value: p.wobble },
        uDistort: { value: p.distort },
        uShake: { value: new THREE.Vector2() },
        uCa: { value: p.ca },
        uDesat: { value: p.desat },
        uScan: { value: p.scan },
        uRoll: { value: p.roll },
        uVignette: { value: p.vignette },
        uExposure: { value: p.exposure },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener(STAGE_RESIZE, () => this.resize());
  }

  // ---------------------------------------------------------------- settings

  applySettings(s: Settings): void {
    this.quality = s.graphics.quality;
    this.pixelCap = this.quality === 'low' ? 1 : this.quality === 'medium' ? 1.5 : 2;
    this.msaa = this.quality === 'high' ? 4 : 0;
    this.renderScale = s.graphics.renderScale;
    this.post.uniforms.uBrightness.value = s.graphics.brightness;
    this.frameInterval = s.graphics.vsync === 'on' ? 0 : 1000 / Number(s.graphics.vsync);
    this.applyProfile();
    this.resize();
  }

  getQuality(): Settings['graphics']['quality'] {
    return this.quality;
  }

  setProfile(p: PostProfile): void {
    this.profile = p;
    this.applyProfile();
  }

  private applyProfile(): void {
    const p = this.profile;
    const u = this.post.uniforms;
    u.uGrain.value = this.quality === 'low' ? p.grainLow : p.grain;
    u.uWobble.value = p.wobble;
    u.uDistort.value = p.distort;
    u.uCa.value = p.ca;
    u.uDesat.value = p.desat;
    u.uScan.value = p.scan;
    u.uRoll.value = p.roll;
    u.uVignette.value = p.vignette;
    u.uExposure.value = p.exposure;
  }

  /** Internal render size in device pixels for a given scale (settings label). */
  renderSizeFor(scale: number): { w: number; h: number } {
    const pr = Math.min(window.devicePixelRatio || 1, this.pixelCap) * scale;
    const f = frameSize();
    return { w: Math.round(f.w * pr), h: Math.round(f.h * pr) };
  }

  /** Cameras whose aspect follows the frame. */
  attachCamera(cam: THREE.PerspectiveCamera): void {
    this.cameras.add(cam);
    const { w, h } = frameSize();
    fitCamera(cam, w, h);
  }

  detachCamera(cam: THREE.PerspectiveCamera): void {
    this.cameras.delete(cam);
  }

  // ---------------------------------------------------------------- effects

  glitch(amount = 1, ms = 180): void {
    this.glitchAmount = Math.max(this.glitchAmount, amount);
    this.glitchUntil = performance.now() + ms;
  }

  setDim(v: number): void {
    this.dimTarget = v;
  }

  /** Instant dim (cuts), bypassing the easing. */
  setDimNow(v: number): void {
    this.dimTarget = v;
    this.post.uniforms.uDim.value = v;
  }

  /** Screen-space camera shake in UV units (tiny values, e.g. 0.002). */
  setShake(x: number, y: number): void {
    this.post.uniforms.uShake.value.set(x, y);
  }

  // ---------------------------------------------------------------- loop

  /** Runs `fn` every frame (respecting the frame cap) until stop(). */
  start(fn: FrameFn): void {
    this.onFrame = fn;
    this.prevNow = 0;
    this.renderer.setAnimationLoop((now) => this.tick(now));
  }

  stop(): void {
    this.onFrame = null;
    this.renderer.setAnimationLoop(null);
  }

  get running(): boolean {
    return this.onFrame !== null;
  }

  private tick(now: number): void {
    if (this.frameInterval && now - this.lastFrame < this.frameInterval - 1) return;
    this.lastFrame = now;
    const dt = this.prevNow ? Math.min((now - this.prevNow) / 1000, 0.1) : 0;
    this.prevNow = now;
    this.elapsed += dt;
    this.onFrame?.(dt, this.elapsed);
  }

  /** Render a scene through the CCTV pass. Call once per frame. */
  render(scene: THREE.Scene, camera: THREE.Camera, t: number, dt: number): void {
    const p = performance.now();
    if (p > this.glitchUntil) this.glitchAmount *= 0.8;
    const u = this.post.uniforms;
    u.uGlitch.value = this.glitchAmount;
    u.uTime.value = t;
    u.uDim.value += (this.dimTarget - u.uDim.value) * Math.min(1, dt * 4);
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }

  private resize(): void {
    const { w, h } = frameSize();
    const pr = Math.min(window.devicePixelRatio || 1, this.pixelCap) * this.renderScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    for (const cam of this.cameras) {
      fitCamera(cam, w, h);
    }
    const rw = Math.max(1, Math.round(w * pr));
    const rh = Math.max(1, Math.round(h * pr));
    this.target?.dispose();
    this.target = new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, samples: this.msaa });
    this.post.uniforms.tDiffuse.value = this.target.texture;
    this.post.uniforms.uRes.value.set(rw, rh);
  }
}

/**
 * Fits a camera to the view. Wider than 16:9 shows more to the sides (the vertical view stays). Narrower
 * zooms out so the 16:9 width of view stays whole: nothing the scene was framed for is cut off.
 */
function fitCamera(cam: THREE.PerspectiveCamera, w: number, h: number): void {
  cam.aspect = w / h;
  cam.zoom = Math.min(1, cam.aspect / DESIGN_ASPECT);
  cam.updateProjectionMatrix();
}

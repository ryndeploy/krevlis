import * as THREE from 'three';
import { frameSize } from '../core/stage';
import type { Settings } from '../systems/settings';
import { concreteTexture, floorTexture, scrawlTexture, tileTexture } from './textures';
import figBow from '../assets/figure/bow.png';
import figStand from '../assets/figure/stand.png';
import figTilt from '../assets/figure/tilt.png';
import figWalk from '../assets/figure/walk.png';

export type FigurePose = 'stand' | 'tilt' | 'walk' | 'bow';
const FIGURE_URLS: Record<FigurePose, string> = { stand: figStand, tilt: figTilt, walk: figWalk, bow: figBow };
/** Height of the standing pose in metres, and in pixels of its image. */
const FIGURE_HEIGHT = 1.8;
const FIGURE_REF_PX = 540;

const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/**
 * CCTV-style post process: line jitter, chromatic offset, heavy desaturation with
 * a teal shadow tint, scanlines, a slow rolling bar, film grain and vignette.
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

  // constant micro wobble, like an old tape transport
  uv.x += (hash(vec2(floor(uv.y * 360.0), floor(t * 24.0))) - 0.5) * 0.0007;

  // glitch: horizontal band tearing
  float bandId = floor(uv.y * 28.0);
  float bandOn = step(0.72, hash(vec2(bandId, floor(t * 22.0))));
  uv.x += (hash(vec2(bandId, floor(t * 50.0))) - 0.5) * 0.06 * uGlitch * bandOn;
  uv.y += (hash(vec2(floor(t * 30.0), 3.0)) - 0.5) * 0.01 * uGlitch;

  vec2 dir = uv - 0.5;
  float ca = 0.0016 + 0.012 * uGlitch;
  vec3 col = sampleCol(uv, dir, ca);

  // simple filmic curve, values are linear here
  col = col / (1.0 + col) * 1.2;
  col = pow(col, vec3(1.12));

  // desaturate and push shadows toward a murky teal
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(l), 0.82);
  vec3 tealShadow = vec3(0.78, 0.98, 1.02);
  col *= mix(tealShadow, vec3(1.0), smoothstep(0.0, 0.6, l));

  col *= uBrightness * uDim;

  // scanlines (resolution independent)
  float scan = 0.955 + 0.045 * sin(vUv.y * uRes.y * 1.6);
  col *= scan;

  // slow rolling bar
  float rb = fract(vUv.y * 0.6 - t * 0.035);
  col *= 1.0 - 0.06 * exp(-pow((rb - 0.5) * 14.0, 2.0));

  // grain
  float g = hash(vUv * uRes + fract(t * 13.37) * 100.0) - 0.5;
  col += g * uGrain * uDim * (0.6 + 0.4 * (1.0 - l));

  // glitch: blocky dropouts
  vec2 blk = floor(vUv * vec2(24.0, 14.0));
  float drop = step(0.993, hash(blk + floor(t * 18.0))) * step(0.6, uGlitch);
  col = mix(col, col * 0.35 + vec3(hash(blk + t)) * 0.05, drop);

  // vignette
  float v = smoothstep(1.05, 0.25, length(dir * vec2(1.25, 1.0)));
  col *= mix(0.25, 1.0, v);

  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(col, 1.0);
}
`;

export type CameraMode = 'title' | 'cctv' | 'approach';

interface Tube {
  mesh: THREE.Mesh;
  light: THREE.PointLight;
  base: number;
  initialMode: 'steady' | 'flicker';
  mode: 'steady' | 'flicker' | 'dead';
  /** Seconds until the next unstable episode (or the next dip inside one). */
  nextEvent: number;
  /** End of the current unstable episode, in scene seconds (0 = steady). */
  episodeEnd: number;
  /** Brightness the tube is easing toward, and where it is now (1 = normal). */
  target: number;
  level: number;
}

export class Background {
  onFlicker: (strength: number) => void = () => {};

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private target!: THREE.WebGLRenderTarget;
  private postScene = new THREE.Scene();
  private postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private post: THREE.ShaderMaterial;
  private tubes: Tube[] = [];
  private figure = new THREE.Group();
  private poses = new Map<FigurePose, THREE.Group>();
  private figureZ = -20.2;
  private figureTargetZ = -20.2;
  private endDoor!: THREE.Mesh;
  private doorLight!: THREE.PointLight;
  private doorOpen = 0;
  private doorOpenTarget = 0;
  private elapsed = 0;
  private prevNow = 0;
  private glitchUntil = 0;
  private glitchAmount = 0;
  private dimTarget = 1;
  private frameInterval = 0;
  private lastFrame = 0;
  private running = false;
  private mouse = new THREE.Vector2();
  /** Eased parallax offset actually applied to the camera. */
  private view = new THREE.Vector2();
  private parallax = true;
  private camMode: CameraMode = 'title';
  private renderScale = 1;
  private pixelCap = 2;
  private msaa = 4;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x050607);
    this.camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.05, 80);
    this.camera.position.set(-0.95, 1.62, 2.2);

    this.scene.fog = new THREE.FogExp2(0x080b0c, 0.048);
    this.scene.background = new THREE.Color(0x050607);

    this.post = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uGlitch: { value: 0 },
        uBrightness: { value: 1 },
        uDim: { value: 1 },
        uGrain: { value: 0.04 },
        uRes: { value: new THREE.Vector2(1920, 1080) },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));

    this.build();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      const mx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const my = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.mouse.set(Math.max(-1, Math.min(1, mx)), Math.max(-1, Math.min(1, my)));
    });
  }

  // ---------------------------------------------------------------- scene

  private build(): void {
    const L = 36; // corridor length
    const W = 3.2;
    const H = 3.0;
    const zMid = 4 - L / 2;
    const tileH = 1.55;

    const tile = (rep: number, seed: number) =>
      new THREE.MeshStandardMaterial({ map: tileTexture(rep, tileH / 1.2, seed), roughness: 0.35, metalness: 0.05 });
    const concrete = (rx: number, ry: number, seed: number) =>
      new THREE.MeshStandardMaterial({ map: concreteTexture(rx, ry, seed), roughness: 0.95 });

    const plane = (w: number, h: number, mat: THREE.Material) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);

    // walls: lower tiles, upper concrete
    for (const side of [-1, 1]) {
      const lower = plane(L, tileH, tile(L / 1.2, side < 0 ? 7 : 8));
      lower.position.set((side * W) / 2, tileH / 2, zMid);
      lower.rotation.y = (-side * Math.PI) / 2;
      this.scene.add(lower);
      const upper = plane(L, H - tileH, concrete(L / 3, (H - tileH) / 3, side < 0 ? 13 : 14));
      upper.position.set((side * W) / 2, tileH + (H - tileH) / 2, zMid);
      upper.rotation.y = (-side * Math.PI) / 2;
      this.scene.add(upper);
      // trim pipe along the tile edge
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, L, 8),
        new THREE.MeshStandardMaterial({ color: 0x3a3d3a, roughness: 0.6, metalness: 0.4 }),
      );
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(side * (W / 2 - 0.04), tileH + 0.03, zMid);
      this.scene.add(pipe);
    }

    const floor = plane(W, L, new THREE.MeshStandardMaterial({ map: floorTexture(W / 1.6, L / 1.6), roughness: 0.55, metalness: 0.1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, zMid);
    this.scene.add(floor);

    const ceil = plane(W, L, concrete(W / 3, L / 3, 31));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, H, zMid);
    this.scene.add(ceil);

    // end wall with a door
    const endZ = 4 - L;
    const endWall = plane(W, H, concrete(1, 1, 41));
    endWall.position.set(0, H / 2, endZ);
    this.scene.add(endWall);
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x24282a, roughness: 0.7, metalness: 0.3 });
    const doorGeo = new THREE.BoxGeometry(0.95, 2.1, 0.05);
    doorGeo.translate(0.475, 1.05, 0); // hinge on the left edge
    this.endDoor = new THREE.Mesh(doorGeo, doorMat);
    this.endDoor.position.set(-0.475, 0, endZ + 0.06);
    this.scene.add(this.endDoor);
    const gap = plane(0.93, 2.08, new THREE.MeshBasicMaterial({ color: 0x9fb4b2 }));
    gap.position.set(0, 1.04, endZ + 0.01);
    this.scene.add(gap);
    this.doorLight = new THREE.PointLight(0xa8c4c0, 0, 6, 2);
    this.doorLight.position.set(0, 1.4, endZ + 0.6);
    this.scene.add(this.doorLight);

    // side doorways (dark recesses) on the right wall
    for (const z of [-6.5, -15.5]) {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 2.2, 1.1),
        new THREE.MeshStandardMaterial({ color: 0x1c1f20, roughness: 0.8 }),
      );
      frame.position.set(W / 2 - 0.05, 1.1, z);
      this.scene.add(frame);
      const dark = plane(0.95, 2.05, new THREE.MeshBasicMaterial({ color: 0x020303 }));
      dark.rotation.y = -Math.PI / 2;
      dark.position.set(W / 2 - 0.115, 1.03, z);
      this.scene.add(dark);
    }

    // scrawl on the right wall
    const scrawl = plane(1.6, 1.6, new THREE.MeshBasicMaterial({ map: scrawlTexture(), transparent: true, opacity: 0.85 }));
    scrawl.rotation.y = -Math.PI / 2;
    scrawl.position.set(W / 2 - 0.01, 1.7, -2.2);
    this.scene.add(scrawl);

    // debris: a bin, a box, scattered papers
    const bin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.18, 0.55, 14),
      new THREE.MeshStandardMaterial({ color: 0x151817, roughness: 0.5 }),
    );
    bin.position.set(W / 2 - 0.3, 0.275, -3.6);
    this.scene.add(bin);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.35, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x3a342a, roughness: 0.9 }),
    );
    box.position.set(-W / 2 + 0.35, 0.175, -9);
    box.rotation.y = 0.4;
    this.scene.add(box);
    const paperMat = new THREE.MeshStandardMaterial({ color: 0x8c8c86, roughness: 1, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const p = plane(0.21, 0.29, paperMat);
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = Math.random() * Math.PI;
      p.position.set((Math.random() - 0.3) * 2.2, 0.005 + i * 0.001, -2 - Math.random() * 10);
      this.scene.add(p);
    }

    // fluorescent tubes
    const tubeGeo = new THREE.BoxGeometry(0.16, 0.05, 1.2);
    const zs = [0.5, -4.5, -9.5, -14.5, -19.5, -24.5, -29.5];
    zs.forEach((z, i) => {
      const mat = new THREE.MeshBasicMaterial({ color: 0xdce8e6 });
      const mesh = new THREE.Mesh(tubeGeo, mat);
      mesh.position.set(0, H - 0.04, z);
      this.scene.add(mesh);
      const base = i === 0 ? 1.4 : i === 5 ? 3.6 : 2.6;
      const light = new THREE.PointLight(0xcfe0dc, base, 9, 1.6);
      light.position.set(0, H - 0.25, z);
      this.scene.add(light);
      const mode: Tube['mode'] = i === 2 || i === 6 ? 'flicker' : 'steady';
      this.tubes.push({ mesh, light, base, initialMode: mode, mode, nextEvent: 5 + Math.random() * 8, episodeEnd: 0, target: 1, level: 1 });
    });

    // cold backlight at the far end so the figure reads as a silhouette
    const back = new THREE.PointLight(0x9fbcb8, 7, 14, 1.4);
    back.position.set(0.2, 1.6, endZ + 4.5);
    this.scene.add(back);

    // ambient fill so nothing is fully black
    this.scene.add(new THREE.HemisphereLight(0x4a5a5c, 0x0a0c0c, 0.12));

    // the figure — a photographic silhouette (cut-out) standing in the corridor.
    // The cameras never orbit it, so a flat card reads as a real person.
    const figGeo = new THREE.PlaneGeometry(1, 1);
    figGeo.translate(0, 0.5, 0); // pivot at the feet
    const loader = new THREE.TextureLoader();
    for (const [pose, url] of Object.entries(FIGURE_URLS) as [FigurePose, string][]) {
      const tex = loader.load(url, (tx) => {
        const img = tx.image as HTMLImageElement;
        // every pose shares one scale: the standing pose is FIGURE_HEIGHT tall
        const k = FIGURE_HEIGHT / FIGURE_REF_PX;
        mesh.scale.set(img.width * k, img.height * k, 1);
        halo.scale.copy(mesh.scale).multiplyScalar(1.06);
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mesh = new THREE.Mesh(
        figGeo,
        new THREE.MeshBasicMaterial({ color: 0x020303, map: tex, transparent: true, alphaTest: 0.02, depthWrite: false }),
      );
      // faint cold rim from the backlight, so up close it is a shape, not a hole
      const halo = new THREE.Mesh(
        figGeo,
        new THREE.MeshBasicMaterial({
          color: 0x9fbcb8,
          alphaMap: tex,
          transparent: true,
          opacity: 0.05,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: true,
        }),
      );
      halo.position.set(0, -0.04, -0.02);
      halo.renderOrder = 1;
      mesh.renderOrder = 2;
      const g = new THREE.Group();
      g.add(halo, mesh);
      g.visible = pose === 'stand';
      this.poses.set(pose, g);
      this.figure.add(g);
    }
    this.figure.position.set(0.35, 0, this.figureZ);
    this.scene.add(this.figure);
  }

  // ---------------------------------------------------------------- control

  applySettings(s: Settings): void {
    const q = s.graphics.quality;
    this.pixelCap = q === 'low' ? 1 : q === 'medium' ? 1.5 : 2;
    this.msaa = q === 'high' ? 4 : 0;
    this.renderScale = s.graphics.renderScale;
    this.post.uniforms.uBrightness.value = s.graphics.brightness;
    this.post.uniforms.uGrain.value = q === 'low' ? 0.022 : 0.028;
    this.frameInterval = s.graphics.vsync === 'on' ? 0 : 1000 / Number(s.graphics.vsync);
    this.resize();
  }

  /** Internal render size in device pixels for a given scale (settings label). */
  renderSizeFor(scale: number): { w: number; h: number } {
    const pr = Math.min(window.devicePixelRatio || 1, this.pixelCap) * scale;
    const f = frameSize();
    return { w: Math.round(f.w * pr), h: Math.round(f.h * pr) };
  }

  private pixelRatio(): number {
    return Math.min(window.devicePixelRatio || 1, this.pixelCap) * this.renderScale;
  }

  glitch(amount = 1, ms = 180): void {
    this.glitchAmount = Math.max(this.glitchAmount, amount);
    this.glitchUntil = performance.now() + ms;
  }

  /** Mouse parallax on/off; off while panels or dialogs sit over the title. */
  setParallax(on: boolean): void {
    this.parallax = on;
  }

  setDim(v: number): void {
    this.dimTarget = v;
  }

  /**
   * Camera framing. 'title' is the menu shot; 'cctv' a fixed high corner
   * security camera; 'approach' looks straight down the corridor (opening).
   * Switching back to 'title' also resets the lingering-on-title changes.
   */
  setCameraMode(mode: CameraMode): void {
    this.camMode = mode;
    this.camera.fov = mode === 'cctv' ? 66 : mode === 'approach' ? 52 : 58;
    this.camera.updateProjectionMatrix();
    if (mode === 'title') {
      this.setFigure(-20.2, true);
      this.setFigurePose('stand');
      this.doorOpenTarget = 0;
      this.tubes.forEach((tb) => (tb.mode = tb.initialMode));
    }
  }

  /** Place the silhouette immediately (the opening drives it directly). */
  setFigure(z: number, visible: boolean): void {
    this.figureZ = this.figureTargetZ = z;
    this.figure.position.z = z;
    this.figure.visible = visible;
  }

  /** Swap the silhouette's pose (hard cut, like a dropped CCTV frame). */
  setFigurePose(pose: FigurePose): void {
    this.poses.forEach((g, k) => (g.visible = k === pose));
  }

  /** Kill or restore every tube at once (hard cuts in the opening). */
  setLightsOut(out: boolean): void {
    this.tubes.forEach((tb) => (tb.mode = out ? 'dead' : tb.initialMode));
  }

  /** Small changes the longer the player lingers on the title screen. */
  setIdleStage(stage: number): void {
    if (stage >= 1) this.figureTargetZ = -15.6;
    if (stage >= 2) {
      this.doorOpenTarget = 0.35;
      const t = this.tubes[4];
      t.mode = 'dead';
    }
    if (stage >= 3) this.figureTargetZ = -10.6;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.prevNow = 0;
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  stop(): void {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  private resize(): void {
    const { w, h } = frameSize();
    const pr = this.pixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const rw = Math.max(1, Math.round(w * pr));
    const rh = Math.max(1, Math.round(h * pr));
    this.target?.dispose();
    this.target = new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, samples: this.msaa });
    this.post.uniforms.tDiffuse.value = this.target.texture;
    this.post.uniforms.uRes.value.set(rw, rh);
  }

  private frame(now: number): void {
    if (this.frameInterval && now - this.lastFrame < this.frameInterval - 1) return;
    this.lastFrame = now;
    const dt = this.prevNow ? Math.min((now - this.prevNow) / 1000, 0.1) : 0;
    this.prevNow = now;
    this.elapsed += dt;
    const t = this.elapsed;

    // camera: slow handheld drift + slight mouse parallax
    const swayX = Math.sin(t * 0.21) * 0.025 + Math.sin(t * 0.53) * 0.01;
    const swayY = Math.sin(t * 0.17 + 1) * 0.015 + Math.sin(t * 0.71) * 0.006;
    // parallax eases toward the mouse (or back to rest while a panel is open)
    const tx = this.parallax ? this.mouse.x : 0;
    const ty = this.parallax ? this.mouse.y : 0;
    const ease = 1 - Math.exp(-dt * 3);
    this.view.x += (tx - this.view.x) * ease;
    this.view.y += (ty - this.view.y) * ease;
    const v = this.view;
    if (this.camMode === 'cctv') {
      // bolted to the ceiling corner: no sway, only a faint mount vibration
      const j = Math.sin(t * 37) * 0.0015;
      this.camera.position.set(1.3, 2.72, 3.4);
      this.camera.lookAt(-0.35 + j, 0.5, -15);
    } else if (this.camMode === 'approach') {
      this.camera.position.set(swayX * 0.6, 1.6 + swayY * 0.6, 2.2);
      this.camera.lookAt(0.05 + swayX, 1.5 + swayY, -24);
    } else {
      this.camera.position.set(-0.95 + swayX + v.x * 0.04, 1.62 + swayY - v.y * 0.02, 2.2);
      this.camera.lookAt(-5.6 + swayX * 2 + v.x * 0.3, 1.38 + swayY - v.y * 0.12, -24);
      this.camera.rotation.z += Math.sin(t * 0.13) * 0.004;
    }

    // tubes
    for (const tube of this.tubes) {
      tube.nextEvent -= dt;
      if (tube.mode === 'dead') {
        tube.light.intensity = 0;
        (tube.mesh.material as THREE.MeshBasicMaterial).color.setHex(0x1a1d1d);
        tube.level = tube.target = 1;
        tube.episodeEnd = 0;
        continue;
      }
      // Mostly dark and steady. Every 8–20 s a short unstable episode: the
      // tube sags to 55–85 % a few times, and only now and then drops low for
      // a single frame-length blip. Levels are eased, never hard-switched.
      if (tube.mode === 'flicker') {
        if (tube.episodeEnd === 0 && tube.nextEvent <= 0) {
          tube.episodeEnd = t + 0.3 + Math.random() * 0.7;
          tube.nextEvent = 0;
          this.onFlicker(0.25 + Math.random() * 0.25);
        }
        if (tube.episodeEnd > 0) {
          if (t >= tube.episodeEnd) {
            tube.episodeEnd = 0;
            tube.target = 1;
            tube.nextEvent = 8 + Math.random() * 12;
          } else if (tube.nextEvent <= 0) {
            const blip = Math.random() < 0.12;
            tube.target = blip ? 0.3 : 0.55 + Math.random() * 0.3;
            tube.nextEvent = blip ? 0.06 : 0.06 + Math.random() * 0.1;
            if (blip) this.onFlicker(0.6);
          }
        }
      }
      tube.level += (tube.target - tube.level) * Math.min(1, dt * 28);
      const hum = 1 + Math.sin(t * 50 + tube.base) * 0.012;
      tube.light.intensity = tube.base * tube.level * hum;
      (tube.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.12 + 0.74 * tube.level);
    }

    // figure creeps toward its target, never while you could notice
    this.figureZ += (this.figureTargetZ - this.figureZ) * Math.min(1, dt * 0.08);
    this.figure.position.z = this.figureZ;
    this.figure.position.x = 0.35 + Math.sin(t * 0.3) * 0.015;

    this.doorOpen += (this.doorOpenTarget - this.doorOpen) * Math.min(1, dt * 0.15);
    this.endDoor.rotation.y = this.doorOpen;
    this.doorLight.intensity = this.doorOpen * 4;

    // post uniforms
    const p = performance.now();
    if (p > this.glitchUntil) this.glitchAmount *= 0.8;
    this.post.uniforms.uGlitch.value = this.glitchAmount;
    this.post.uniforms.uTime.value = t;
    const dim = this.post.uniforms.uDim;
    dim.value += (this.dimTarget - dim.value) * Math.min(1, dt * 4);

    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }
}

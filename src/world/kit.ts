import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';

/**
 * Small building blocks for the world's spaces: painted signs, stand-in people and falling snow.
 * Everything is tracked by the LevelBuilder it is given, so a zone disposes in one call.
 */

/** A canvas texture tracked by the level. */
/** Anisotropic filtering for every level texture: the GPU's limit, at most 8 (set once the renderer exists). */
let ANISO = 4;
export function setMaxAnisotropy(hw: number): void {
  ANISO = Math.max(1, Math.min(8, hw));
}
export function texAniso(): number {
  return ANISO;
}

export function canvasTex(L: LevelBuilder, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = ANISO;
  return L.track(tex);
}

export interface SignOpts {
  bg?: string;
  fg?: string;
  font?: string;
  border?: string;
  /** Lit from inside (neon, an exit sign): unlit material at full brightness. */
  glow?: boolean;
  lines?: string[];
}

/** A flat sign (text on a panel), `w` x `h` metres, facing +Z. */
export function sign(L: LevelBuilder, text: string, w: number, h: number, o: SignOpts = {}): THREE.Mesh {
  // a long, low sign at 256 px tall would need a canvas over 2048 wide, and the canvas was cut there while the panel
  // kept its width: the text ran off both ends ("…VEHILL POLICE DEPARTM…"). Such a sign is drawn lower instead, so
  // the canvas keeps the panel's proportions.
  const px = Math.min(256, Math.floor((2048 * h) / w));
  const cw = Math.round((px * w) / h);
  const lines = o.lines ?? [text];
  const tex = canvasTex(L, Math.min(2048, cw), px, (c) => {
    c.fillStyle = o.bg ?? '#1b1d1c';
    c.fillRect(0, 0, c.canvas.width, px);
    if (o.border) {
      c.strokeStyle = o.border;
      c.lineWidth = 10;
      c.strokeRect(8, 8, c.canvas.width - 16, px - 16);
    }
    c.fillStyle = o.fg ?? '#d9d6c8';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const size = Math.floor((px * 0.62) / lines.length);
    c.font = o.font ?? `700 ${size}px "IBM Plex Mono", monospace`;
    // the text is measured: wider than the panel less about one letter's margin each side, it is set smaller (a sign
    // that fits is drawn exactly as before)
    if (!o.font) {
      const widest = Math.max(...lines.map((ln) => c.measureText(ln).width));
      const room = c.canvas.width - 2 * size * 0.62;
      if (widest > room) c.font = `700 ${Math.floor((size * room) / widest)}px "IBM Plex Mono", monospace`;
    }
    if (o.glow) {
      c.shadowColor = o.fg ?? '#fff';
      c.shadowBlur = 18;
    }
    lines.forEach((ln, i) => c.fillText(ln, c.canvas.width / 2, (px * (i + 0.5)) / lines.length + 4));
  });
  const mat = o.glow ? L.track(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })) : L.mat({ map: tex, roughness: 0.8 });
  // a sign is hung a centimetre or two off a wall: drawn a little nearer still, so it never trades places with the wall
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -1;
  mat.polygonOffsetUnits = -2;
  const geo = L.track(new THREE.PlaneGeometry(w, h));
  const m = new THREE.Mesh(geo, mat);
  m.userData.noRay = true;
  return m;
}

export interface FigureOpts {
  coat: number;
  pants?: number;
  skin?: number;
  hair?: number;
  /** Standing height in metres (default 1.74). */
  height?: number;
  /** Sitting (a car seat, a chair): legs bent forward. */
  seated?: boolean;
  /** Long coat to the knee. */
  long?: boolean;
  /** Longer hair at the back. */
  longHair?: boolean;
  /** A peaked patrol cap. */
  cap?: boolean;
}

/**
 * A stand-in person (PLACEHOLDER: no character models exist yet; see the design doc's risk list). Plain shapes,
 * no face: under the CCTV picture they read as people in coats at a distance. Faces the -Z direction at rotation 0;
 * the group's origin is on the floor between the feet (seated: on the seat).
 */
export function figure(L: LevelBuilder, o: FigureOpts): THREE.Group {
  const g = new THREE.Group();
  const k = (o.height ?? 1.74) / 1.74;
  const coat = L.mat({ color: o.coat, roughness: 0.9 });
  const pants = L.mat({ color: o.pants ?? 0x1c1d20, roughness: 0.9 });
  const skin = L.mat({ color: o.skin ?? 0x9c8270, roughness: 0.75 });
  const hair = L.mat({ color: o.hair ?? 0x1e1a17, roughness: 0.95 });
  const shoe = L.mat({ color: 0x0e0e0f, roughness: 0.6 });
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const m = new THREE.Mesh(L.track(geo), mat);
    m.position.set(x * k, y * k, z * k);
    m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  if (o.seated) {
    // thighs forward along -z, shins down
    for (const sx of [-0.1, 0.1]) {
      part(new THREE.BoxGeometry(0.15 * k, 0.15 * k, 0.46 * k), pants, sx, 0.05, -0.2);
      part(new THREE.BoxGeometry(0.13 * k, 0.44 * k, 0.14 * k), pants, sx, -0.17, -0.42);
      part(new THREE.BoxGeometry(0.11 * k, 0.07 * k, 0.24 * k), shoe, sx, -0.38, -0.48);
    }
    const torso = part(new THREE.BoxGeometry(0.42 * k, 0.6 * k, 0.24 * k), coat, 0, 0.42, 0.02);
    torso.rotation.x = -0.08;
    for (const sx of [-0.25, 0.25]) part(new THREE.BoxGeometry(0.11 * k, 0.5 * k, 0.12 * k), coat, sx, 0.36, -0.08, -0.6);
    part(new THREE.CylinderGeometry(0.055 * k, 0.06 * k, 0.1 * k, 10), skin, 0, 0.77, 0);
    part(new THREE.SphereGeometry(0.115 * k, 18, 14), skin, 0, 0.91, 0);
    part(new THREE.SphereGeometry(0.121 * k, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.925, 0.012);
    return g;
  }
  const hip = 0.88;
  for (const sx of [-0.1, 0.1]) {
    part(new THREE.BoxGeometry(0.14 * k, hip * k, 0.15 * k), pants, sx, hip / 2, 0);
    part(new THREE.BoxGeometry(0.12 * k, 0.07 * k, 0.26 * k), shoe, sx, 0.035, -0.04);
  }
  const coatLen = o.long ? 0.98 : 0.66;
  part(new THREE.BoxGeometry(0.44 * k, coatLen * k, 0.26 * k), coat, 0, 1.48 - coatLen / 2, 0);
  for (const sx of [-0.27, 0.27]) {
    part(new THREE.BoxGeometry(0.11 * k, 0.62 * k, 0.12 * k), coat, sx, 1.16, 0);
    part(new THREE.BoxGeometry(0.08 * k, 0.09 * k, 0.09 * k), skin, sx, 0.81, 0);
  }
  part(new THREE.CylinderGeometry(0.055 * k, 0.065 * k, 0.12 * k, 10), skin, 0, 1.53, 0);
  part(new THREE.SphereGeometry(0.115 * k, 18, 14), skin, 0, 1.67, 0);
  part(new THREE.SphereGeometry(0.121 * k, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 1.685, 0.012);
  if (o.longHair) part(new THREE.BoxGeometry(0.22 * k, 0.24 * k, 0.07 * k), hair, 0, 1.56, 0.1);
  if (o.cap) {
    const capMat = L.mat({ color: 0x15181f, roughness: 0.7 });
    part(new THREE.CylinderGeometry(0.13 * k, 0.125 * k, 0.08 * k, 16), capMat, 0, 1.78, 0);
    part(new THREE.BoxGeometry(0.2 * k, 0.015 * k, 0.1 * k), capMat, 0, 1.745, -0.12);
  }
  return g;
}

/** Falling snow in a box that follows a point (the player). */
export interface Snow {
  /** Both layers of flakes (small ones, many; big ones, few): add this to the scene, hide it to stop drawing. */
  points: THREE.Group;
  update(dt: number, at: THREE.Vector3, wind?: number, streak?: number): void;
  /** Changes the fall (sleet: fast, thin, grey). Nothing passed is the snow as it always was. */
  setStyle(s: { fall?: number; sway?: number; size?: number; opacity?: number; color?: number }): void;
}

/**
 * One snowflake for a PointsMaterial's map: round, white, its edge fading to nothing (a radial gradient), so a flake
 * is a soft dot, not the square a map-less point draws. With alphaTest the fully clear corners are dropped outright.
 */
export function flakeTex(L: LevelBuilder): THREE.CanvasTexture {
  return canvasTex(L, 32, 32, (c) => {
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
  });
}

/**
 * Falling snow round a point (the eye), in two layers: about four in five small flakes and one in five big ones, so
 * they do not all look the same size. Sizes are in metres with sizeAttenuation, so far flakes look smaller. Fall,
 * wind and sway are as before (per flake, by its index).
 */
export function snow(L: LevelBuilder, count = 900, size = 14, height = 7, opacity = 0.7): Snow {
  // fall: speed multiplier; sway: side drift multiplier (sleet falls fast and straight). 1 / 1 is the snow as it always was.
  let fall = 1;
  let sway = 1;
  const mats: THREE.PointsMaterial[] = [];
  const map = flakeTex(L);
  const group = new THREE.Group();
  group.userData.noRay = true;
  const half = size / 2;
  const layers = [
    { n: Math.round(count * 0.8), px: 0.045, op: opacity },
    { n: Math.round(count * 0.2), px: 0.09, op: opacity * 0.85 },
  ].map(({ n, px, op }) => {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * size;
      pos[i * 3 + 1] = Math.random() * height;
      pos[i * 3 + 2] = (Math.random() - 0.5) * size;
    }
    const geo = L.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = L.track(
      new THREE.PointsMaterial({ color: 0xdfe3e2, size: px, map, sizeAttenuation: true, transparent: true, opacity: op, alphaTest: 0.02, depthWrite: false }),
    );
    mats.push(mat);
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.userData.noRay = true;
    group.add(pts);
    return { geo, n };
  });
  return {
    points: group,
    setStyle(s) {
      fall = s.fall ?? 1;
      sway = s.sway ?? 1;
      mats.forEach((m, i) => {
        m.color.set(s.color ?? 0xdfe3e2);
        m.size = (i ? 0.09 : 0.045) * (s.size ?? 1);
        m.opacity = (i ? opacity * 0.85 : opacity) * (s.opacity ?? 1);
      });
    },
    update(dt, at, wind = 0.25, streak = 0) {
      group.position.set(at.x, 0, at.z);
      for (const { geo, n } of layers) {
        const a = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < n; i++) {
          let y = a.getY(i) - dt * (0.6 + (i % 7) * 0.06) * fall;
          let x = a.getX(i) + dt * (wind + Math.sin(y * 1.3 + i) * 0.15) * sway;
          let z = a.getZ(i) + dt * streak;
          if (y < 0) y += height;
          if (x > half) x -= size;
          if (x < -half) x += size;
          if (z > half) z -= size;
          if (z < -half) z += size;
          a.setXYZ(i, x, y, z);
        }
        a.needsUpdate = true;
      }
    },
  };
}

/**
 * Snow or sleet that does not fall indoors: nothing of it is drawn inside these boxes (world metres, [x0, y0, z0, x1, y1, z1]),
 * so it is still seen through a window from inside, and not in a room seen from outside.
 */
export function keepOut(o: THREE.Object3D, rooms: readonly (readonly [number, number, number, number, number, number])[]): void {
  const f = (n: number) => n.toFixed(3);
  const test = rooms.map(([x0, y0, z0, x1, y1, z1]) => `if (all(greaterThan(vAir, vec3(${f(x0)}, ${f(y0)}, ${f(z0)}))) && all(lessThan(vAir, vec3(${f(x1)}, ${f(y1)}, ${f(z1)})))) discard;`).join('\n');
  o.traverse((c) => {
    const m = (c as THREE.Points).material as THREE.Material | undefined;
    if (!m) return;
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAir;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAir = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAir;').replace('void main() {', `void main() {\n${test}`);
    };
    m.customProgramCacheKey = () => `air:${test}`;
  });
}

/** Sleet: thin grey streaks falling fast in a box that follows a point (the eye). */
export function sleet(L: LevelBuilder, count = 900, size = 16, height = 7): { lines: THREE.LineSegments; update(dt: number, at: THREE.Vector3): void } {
  const pos = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * size;
    const y = Math.random() * height;
    const z = (Math.random() - 0.5) * size;
    pos.set([x, y, z, x - 0.03, y + 0.32, z], i * 6);
  }
  const geo = L.track(new THREE.BufferGeometry());
  const a = new THREE.BufferAttribute(pos, 3);
  geo.setAttribute('position', a);
  const lines = new THREE.LineSegments(geo, L.track(new THREE.LineBasicMaterial({ color: 0xaeb8c0, transparent: true, opacity: 0.45, depthWrite: false })));
  lines.frustumCulled = false;
  lines.userData.noRay = true;
  return {
    lines,
    update(dt, at) {
      lines.position.set(at.x, 0, at.z);
      for (let i = 0; i < count; i++) {
        let y = pos[i * 6 + 1] - dt * 7.5 * (1 + (i % 5) * 0.08);
        if (y < 0) y += height;
        pos[i * 6 + 1] = y;
        pos[i * 6 + 4] = y + 0.32;
      }
      a.needsUpdate = true;
    },
  };
}

/** Seeded random for repeatable layouts. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

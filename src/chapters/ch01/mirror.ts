import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import STRANGER from '../../assets/figure/stranger.webp';
import { narrowTo } from '../../render/mirrorView';

/**
 * The mirror is live only for someone standing in the bathroom (three.js already skips it when it is out of the
 * picture): in the widened flat x -10.2 … -7.93, z 1 … 3.6. It fades over the doorway to the old dark glass.
 */
const ROOM = { maxX: -7.95, minZ: 1.0 };
const FADE = 0.35;
/** What the glass can show: the bathroom and the bit of living room past its doorway. The rest of the flat is left out. */
const SEEN = new THREE.Box3(new THREE.Vector3(-10.4, -0.2, 0.9), new THREE.Vector3(-5.6, 3.4, 3.8));
/** Share of the torch's light the old glass gives back. */
const BOUNCE = 0.8;

const SHADER = {
  name: 'BathMirror',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uLive: { value: 0 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vRef;
    varying vec2 vUv;
    void main() {
      vRef = textureMatrix * vec4(position, 1.0);
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uLive;
    varying vec4 vRef;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      vec3 seen = texture2DProj(tDiffuse, vRef).rgb;
      // dried condensation: heavier at the foot and the edges, thin runs down the glass
      vec2 e = min(vUv, 1.0 - vUv);
      float edge = 1.0 - smoothstep(0.0, 0.12, min(e.x, e.y));
      float film = noise(vUv * vec2(7.0, 9.0)) * 0.5 + noise(vUv * vec2(46.0, 5.0)) * 0.3 + noise(vUv * 90.0) * 0.2;
      film *= 0.03 + 0.45 * edge + 0.22 * (1.0 - smoothstep(0.0, 0.25, vUv.y)); // clear in the middle, where he sees his face
      vec3 glass = seen * color * (1.0 - film) + vec3(dot(seen, vec3(0.33))) * film * 0.6;
      gl_FragColor = vec4(mix(vec3(0.0012, 0.0015, 0.0016), glass, uLive), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export interface BathMirror {
  mesh: Reflector;
  /** The player's body: drawn in the mirror even while out of the player's own view. */
  body: THREE.Object3D | null;
  /** Turns his arm as others see it, just before the mirror is drawn; what it returns puts it back. */
  pose: (() => (() => void) | null) | null;
  /** The torch: what it throws on the glass comes back into the room (on Aaron's face), as seen in the mirror. */
  torch: THREE.SpotLight | null;
  /** Things the mirror does not show. */
  hidden: THREE.Object3D[];
  /** Drawn in the glass and nowhere else, while its `userData.on` is set: turn round and there is nobody. */
  onlyHere: THREE.Object3D | null;
  /** The level: its meshes outside SEEN are found once, on the first look, and skipped. */
  level: THREE.Object3D | null;
  dispose(): void;
}

/** Height of the figure (m), and the picture's width against its height (stranger.webp, 338 x 1024). */
const TALL = 2.06;
const SHAPE = 338 / 1024;
/** How far the traces of hair and cloth in the black are brought up, to be just seen in the old glass. */
const LIFT = 4.5;

/**
 * Somebody (2026-12-26): a black figure, nobody the story knows, its neck bent over. Not Noah, whose pictures are not
 * used here. The picture is OpenAI's (2026-12-27; cut out by art/figure/make_stranger.py): black, with no face, and
 * only a trace of hair and cloth in it. Facing +z; `scale.x` -1 bends the neck the other way.
 */
export function makeStranger(track: <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(x: T) => T): THREE.Mesh {
  const map = track(new THREE.TextureLoader().load(STRANGER));
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    track(new THREE.PlaneGeometry(TALL * SHAPE, TALL)),
    track(new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, fog: false })),
  );
  m.material.color.setScalar(LIFT);
  m.visible = false;
  m.userData.noRay = true;
  return m;
}

/** The mirror over the bathroom sink. Only Aaron is in it (and once, for a moment, `onlyHere`). */
export function makeBathMirror(w: number, h: number): BathMirror {
  const geo = new THREE.PlaneGeometry(w, h);
  const mesh = new Reflector(geo, { textureWidth: 768, textureHeight: 1005, clipBias: 0.002, multisample: 4, shader: SHADER, color: 0xe4eae7 });
  const live = (mesh.material as THREE.ShaderMaterial).uniforms.uLive;
  const at = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  /** The torch as its own reflection behind the glass. Returns what puts it back. */
  const bounce = (fl: THREE.SpotLight, camera: THREE.Object3D): (() => void) => {
    const keep = { p: fl.position.clone(), t: fl.target.position.clone(), i: fl.intensity, s: fl.shadow.intensity };
    normal.set(0, 0, 1).transformDirection(mesh.matrixWorld);
    fl.getWorldPosition(from);
    fl.target.getWorldPosition(to);
    // how much of the beam's core meets the glass; the lit tiles around it give a little light back in any case
    const run = to.clone().sub(from).normalize();
    const toward = -run.dot(normal);
    let hit = 0;
    if (toward > 0.05) {
      const p = mesh.worldToLocal(from.clone().addScaledVector(run, from.clone().sub(at).dot(normal) / toward));
      const out = Math.hypot(Math.max(0, Math.abs(p.x) - w / 2), Math.max(0, Math.abs(p.y) - h / 2));
      hit = 1 - THREE.MathUtils.smoothstep(out, 0, 0.35);
    }
    for (const v of [from, to]) v.addScaledVector(normal, -2 * v.clone().sub(at).dot(normal));
    fl.position.copy(camera.worldToLocal(from));
    fl.target.position.copy(camera.worldToLocal(to));
    fl.intensity *= BOUNCE * (0.1 + 0.9 * hit);
    fl.shadow.intensity = 0; // its shadow map was drawn from the other side of the glass
    return () => {
      fl.position.copy(keep.p);
      fl.target.position.copy(keep.t);
      fl.intensity = keep.i;
      fl.shadow.intensity = keep.s;
      fl.updateMatrixWorld();
      fl.target.updateMatrixWorld();
    };
  };
  const narrow = narrowTo(mesh, w, h);
  const self: BathMirror = {
    mesh,
    body: null,
    pose: null,
    torch: null,
    hidden: [],
    onlyHere: null,
    level: null,
    dispose() {
      geo.dispose();
      mesh.dispose();
    },
  };
  const draw = mesh.onBeforeRender;
  mesh.onBeforeRender = (...a) => {
    at.setFromMatrixPosition(mesh.matrixWorld);
    eye.setFromMatrixPosition(a[2].matrixWorld);
    live.value = eye.z < ROOM.minZ ? 0 : 1 - THREE.MathUtils.smoothstep(eye.x, ROOM.maxX, ROOM.maxX + FADE);
    if (live.value <= 0) return;
    const body = self.body;
    const was = body?.visible ?? false;
    if (self.level) {
      const box = new THREE.Box3();
      self.level.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o !== mesh && !o.children.length && !box.setFromObject(o).intersectsBox(SEEN)) self.hidden.push(o);
      });
      self.level = null;
    }
    const shown = self.hidden.filter((o) => o.visible);
    if (body) body.visible = true;
    shown.forEach((o) => (o.visible = false));
    const other = self.onlyHere?.userData.on ? self.onlyHere : null;
    if (other) other.visible = true;
    const putBack = self.torch?.parent ? bounce(self.torch, self.torch.parent) : null;
    const armBack = self.pose?.() ?? null;
    const eyes = a[2] as THREE.Camera;
    const wide = narrow(eyes);
    draw.apply(mesh, a);
    wide();
    armBack?.();
    putBack?.();
    if (body) body.visible = was;
    if (other) other.visible = false;
    shown.forEach((o) => (o.visible = true));
  };
  return self;
}

import * as THREE from 'three';

/**
 * Dust hanging in the air, seen only where the flashlight beam passes through it.
 *
 * A few thousand points fill a box that travels with the camera (each point wraps around inside the box, so
 * the dust never runs out). Each point drifts slowly on its own and is lit by the beam alone: inside the cone,
 * fading with distance and with the beam's strength. Outside the beam, and with the flashlight off, it is
 * not there at all. It adds light (additive) and never writes depth, so it cannot hide anything; walls in front
 * of it still hide it.
 */
export class BeamDust {
  readonly points: THREE.Points;
  private readonly mat: THREE.ShaderMaterial;
  private readonly pos = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly tgt = new THREE.Vector3();
  private readonly size = new THREE.Vector2();
  private time = 0;

  constructor(count = 2200, box = 7) {
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    const s = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) {
        p[i * 3 + k] = (Math.random() - 0.5) * box;
        s[i * 3 + k] = Math.random();
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(s, 3));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCam: { value: new THREE.Vector3() },
        uBox: { value: box },
        uLightPos: { value: new THREE.Vector3() },
        uLightDir: { value: new THREE.Vector3(0, 0, -1) },
        uCosOuter: { value: 0.9 },
        uCosInner: { value: 0.98 },
        uRange: { value: 7 },
        uLevel: { value: 0 },
        uPx: { value: 600 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 seed;
        uniform float uTime, uBox, uCosOuter, uCosInner, uRange, uLevel, uPx;
        uniform vec3 uCam, uLightPos, uLightDir;
        varying float vLit;
        void main() {
          vec3 p = position;
          // slow, separate drift on each mote, settling very slightly
          p += vec3(sin(uTime * 0.11 + seed.x * 6.28) * 0.18,
                    sin(uTime * 0.07 + seed.y * 6.28) * 0.12 - uTime * 0.006,
                    cos(uTime * 0.09 + seed.z * 6.28) * 0.18);
          p = uCam + mod(p - uCam + 0.5 * uBox, uBox) - 0.5 * uBox;
          vec3 L = p - uLightPos;
          float d = length(L);
          float cone = smoothstep(uCosOuter, uCosInner, dot(L / max(d, 1e-4), uLightDir));
          float fall = clamp(1.0 - d / uRange, 0.0, 1.0);
          // the nearest half metre is too close to the lens to read as dust
          float near = smoothstep(0.25, 0.8, d);
          // each mote catches the light now and then as it turns
          float glint = 0.55 + 0.45 * sin(uTime * (0.6 + seed.y) + seed.z * 40.0);
          vLit = cone * fall * near * glint * uLevel;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = max(1.5, uPx * (0.009 + 0.011 * seed.x) / -mv.z);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vLit;
        void main() {
          if (vLit < 0.003) discard;
          float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5));
          gl_FragColor = vec4(vec3(0.95, 0.92, 0.84) * vLit * a * 0.8, 1.0);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
  }

  /** Follows the camera and the flashlight. `level` 0…1 is the beam's strength right now (0 when off). */
  update(dt: number, camera: THREE.PerspectiveCamera, light: THREE.SpotLight, level: number, renderer: THREE.WebGLRenderer): void {
    this.time += dt;
    const u = this.mat.uniforms;
    u.uTime.value = this.time;
    camera.getWorldPosition(u.uCam.value);
    light.getWorldPosition(this.pos);
    light.target.getWorldPosition(this.tgt);
    this.dir.subVectors(this.tgt, this.pos).normalize();
    u.uLightPos.value.copy(this.pos);
    u.uLightDir.value.copy(this.dir);
    u.uCosOuter.value = Math.cos(light.angle);
    u.uCosInner.value = Math.cos(light.angle * (1 - light.penumbra));
    u.uRange.value = Math.min(light.distance || 10, 8);
    u.uLevel.value = level;
    renderer.getDrawingBufferSize(this.size);
    u.uPx.value = this.size.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    this.points.visible = level > 0.01;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}

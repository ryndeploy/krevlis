import * as THREE from 'three';
import { ShaderChunk } from 'three';

/**
 * No lamp of the building throws shadows (there are too many), so light went through 307's walls: the corridor's lamps
 * lit a flat without power, and the flat's would light the corridor. Its rooms are plain boxes with one doorway each, so
 * whether a lamp reaches a point is worked out as the point is drawn: the line between them has to pass the doorways.
 */
export interface WallLight {
  /** How far 307's front door stands open, 0..1. */
  door: { value: number };
  /** How much of the building's faint fill there is: in the living room, kitchen and bath, and in the bedroom. */
  fill: { value: THREE.Vector2 };
}

const FUNCTIONS = /* glsl */ `
uniform float uFlatDoor;
uniform vec2 uFlatFill;
float flatSlit(float v, float a, float b) { return smoothstep(a - 0.05, a + 0.05, v) * (1.0 - smoothstep(b - 0.05, b + 0.05, v)); }
bool inFlat(vec3 p, float east) { return p.x < east && p.x > -10.4 && p.z > -3.1 && p.z < 7.07 && p.y > 5.9 && p.y < 8.9; }
bool inBath(vec3 p) { return p.x < -8.0 && p.z > 1.0 && p.z < 3.6; }
vec3 flatWorld(vec3 v) { return (v - viewMatrix[3].xyz) * mat3(viewMatrix); }
float flatLit(vec3 l, vec3 p) {
  bool li = inFlat(l, -1.1);
  bool pi = inFlat(p, -1.115);
  if (!li && !pi) return 1.0;
  float k = 1.0;
  if (li != pi) {
    vec3 c = mix(l, p, (-1.115 - l.x) / (p.x - l.x));
    k *= uFlatDoor * flatSlit(c.z, 2.53, 3.47) * (1.0 - smoothstep(8.02, 8.12, c.y));
  }
  if ((l.z < 1.0) != (p.z < 1.0)) {
    vec3 c = mix(l, p, (1.0 - l.z) / (p.z - l.z));
    if (c.x < -1.12) k *= flatSlit(c.x, -3.4, -2.5) * (1.0 - smoothstep(8.0, 8.1, c.y));
  }
  if (inBath(l) != inBath(p)) {
    vec3 c = mix(l, p, (-8.0 - l.x) / (p.x - l.x));
    k *= flatSlit(c.z, 2.5, 3.3) * (1.0 - smoothstep(8.0, 8.1, c.y));
  }
  return k;
}
`;
const AT = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
const BEGIN = ShaderChunk.lights_fragment_begin.replace(AT, `${AT}\n\t\tdirectLight.color *= flatLit( flatWorld( pointLight.position ), flatPoint );`).replace('IncidentLight directLight;', 'IncidentLight directLight;\nvec3 flatPoint = flatWorld( geometryPosition );');
const MAPS = /* glsl */ `#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse )
  if (inFlat(flatPoint, -1.115)) irradiance *= flatPoint.z < 1.0 ? uFlatFill.y : uFlatFill.x;
#endif`;

/** A lit material that heeds 307's walls (and one already changed keeps its change). */
export function behindWalls(mat: THREE.Material, w: WallLight): void {
  if (mat.userData.walls) return;
  mat.userData.walls = true;
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    s.uniforms.uFlatDoor = w.door;
    s.uniforms.uFlatFill = w.fill;
    s.fragmentShader = s.fragmentShader
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${FUNCTIONS}`)
      .replace('#include <lights_fragment_begin>', BEGIN)
      .replace('#include <lights_fragment_maps>', MAPS);
  };
  mat.customProgramCacheKey = () => `${key}|walls`;
}

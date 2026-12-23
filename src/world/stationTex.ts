import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';
import { textures } from '../game/textures';
import { texAniso } from './kit';
import linoUrl from '../assets/station/lino.jpg';
import lobbyUrl from '../assets/station/lobby.jpg';
import paintUrl from '../assets/station/paint.jpg';
import ceilUrl from '../assets/station/ceil.jpg';
import facadeUrl from '../assets/station/facade.jpg';
import asphaltUrl from '../assets/station/asphalt.jpg';
import stoneUrl from '../assets/station/stone.jpg';
import doorUrl from '../assets/station/door.jpg';

/**
 * The station's own surfaces (2026-12-20, 룡: not the tenement's textures; drawn with OpenAI's image model, made
 * seamless). Every one is laid in world metres, not stretched over its box: a floor reads x / z, a wall its run and
 * its height, so a 30 m corridor wall and a 1 m pier show the same block size. `low` paints the wall's lower metre
 * another colour (the design: light green below 1 m, ivory above) with a thin darker line at the change; on 2F
 * (floor 5.0) the metre is counted from that floor.
 */
const URL = { lino: linoUrl, lobby: lobbyUrl, paint: paintUrl, ceil: ceilUrl, facade: facadeUrl, asphalt: asphaltUrl, stone: stoneUrl };
/** Metres one picture covers (width, height). */
const TILE: Record<keyof typeof URL, [number, number]> = {
  lino: [2.4, 2.4],
  lobby: [1.2, 1.2],
  paint: [2.0, 1.33],
  ceil: [1.2, 1.2],
  facade: [1.6, 1.07],
  asphalt: [3.5, 3.5],
  stone: [2.4, 1.6],
};


/**
 * The solid doors' painted steel (2026-12-21). Unlike the walls it is laid on the leaf's own faces (box UVs), not in
 * world metres: a leaf turns about its hinge, and a world-laid picture would slide over it as it opened.
 */
export function stationDoorMat(L: LevelBuilder): THREE.MeshStandardMaterial {
  const tex = L.track(textures.load(doorUrl));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = texAniso();
  return L.mat({ map: tex, roughness: 0.55, metalness: 0.25 }) as THREE.MeshStandardMaterial;
}

export function stationMat(L: LevelBuilder, kind: keyof typeof URL, o: { tint?: number; low?: number; roughness?: number } = {}): THREE.MeshStandardMaterial {
  const tex = L.track(textures.load(URL[kind]));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = texAniso();
  const m = L.mat({ map: tex, color: o.tint ?? 0xffffff, roughness: o.roughness ?? 0.85 }) as THREE.MeshStandardMaterial;
  const [tw, th] = TILE[kind];
  const low = new THREE.Color(o.low ?? 0xffffff);
  const two = o.low !== undefined;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTile = { value: new THREE.Vector2(tw, th) };
    sh.uniforms.uLow = { value: new THREE.Vector3(low.r, low.g, low.b) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWN;\nuniform vec2 uTile;\nuniform vec3 uLow;')
      .replace(
        '#include <map_fragment>',
        `vec3 an = abs(vWN);
vec2 wuv = an.y > 0.5 ? vWPos.xz : (an.x > an.z ? vec2(vWPos.z, vWPos.y) : vec2(vWPos.x, vWPos.y));
diffuseColor *= texture2D(map, wuv / uTile);
${two ? 'if (an.y < 0.5) { float ly = vWPos.y >= 5.0 ? vWPos.y - 5.0 : vWPos.y; diffuseColor.rgb *= ly < 1.0 ? uLow : vec3(1.0); if (abs(ly - 1.0) < 0.012) diffuseColor.rgb *= 0.55; }' : ''}`,
      );
  };
  m.customProgramCacheKey = () => `station-${kind}-${two ? o.low : 'one'}`;
  return m;
}

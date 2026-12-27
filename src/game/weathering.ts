import * as THREE from 'three';
import type { Weather } from '../systems/audio';

/**
 * What the weather leaves on Aaron's clothes (룡 2026-12-28): rain soaks in dark, shoulders first; snow catches in
 * flecks on whatever faces up. It comes slowly while he is out in it. Indoors the snow melts into the cloth, and the
 * cloth dries. A look only: nothing is saved, and nothing in the story asks for it.
 */
const damp = { wet: 0, snow: 0 };

/** Seconds to be as wet, or as white, as it gets; to melt; and to dry. */
const TIME = { soak: 45, settle: 60, melt: 30, dry: 180 };
/** As far as each goes, by what falls. Sleet is mostly rain. */
const MOST = { snow: { wet: 0.25, snow: 0.7 }, sleet: { wet: 1, snow: 0.1 } } as const;

const uDamp = { value: new THREE.Vector2() };

/** Once a frame. `falling`: what comes down on him here; null under a roof, or on a dry day. */
export function weather(dt: number, falling: Weather | null): void {
  const most = falling && falling !== 'overcast' ? MOST[falling] : null;
  if (most && damp.snow <= most.snow) damp.snow = Math.min(most.snow, damp.snow + dt / TIME.settle);
  else if (damp.snow > 0) {
    const gone = Math.min(damp.snow, dt / TIME.melt);
    damp.snow -= gone;
    damp.wet = Math.min(1, damp.wet + gone * 0.35);
  }
  if (most && damp.wet <= most.wet) damp.wet = Math.min(most.wet, damp.wet + dt / TIME.soak);
  else damp.wet = Math.max(0, damp.wet - dt / TIME.dry);
  uDamp.value.set(damp.wet, damp.snow);
}

/** Dev and tests: how wet and how white he is now. */
export const dampness = damp;

/** Lets a garment take the weather. `metre`: its own units in a metre. `hair`: a head: its crown alone takes it, not the face. */
export function takesWeather(mat: THREE.MeshStandardMaterial, metre: number, hair = false): void {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  const scale = { value: 1 / metre };
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    s.uniforms.uDamp = uDamp;
    s.uniforms.uRest = scale;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform float uRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position * uRest;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vRest;
uniform vec2 uDamp;
float wxHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float wxNoise( vec3 x ) {
  vec3 i = floor( x ); vec3 f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( wxHash( i ), wxHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( wxHash( i + vec3( 0, 1, 0 ) ), wxHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( wxHash( i + vec3( 0, 0, 1 ) ), wxHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( wxHash( i + vec3( 0, 1, 1 ) ), wxHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if ( uDamp.x + uDamp.y > 0.001 ) {
  float wxUp = dot( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );
  float wxOn = ${hair ? `smoothstep( ${(0.4 / metre).toFixed(5)}, ${(0.62 / metre).toFixed(5)}, vRest.y )` : '1.0'};
  float wxPatch = 0.65 * wxNoise( vRest * 14.0 ) + 0.35 * wxNoise( vRest * 47.0 );
  float wxWet = wxOn * smoothstep( 0.0, 0.35, uDamp.x * 1.35 + 0.3 * wxUp * uDamp.x - wxPatch );
  diffuseColor.rgb *= 1.0 - 0.45 * wxWet;
  roughnessFactor = mix( roughnessFactor, 0.42, 0.75 * wxWet );
  // flecks a few millimetres wide, thickest where the cloth faces up, and a thin crust in patches there
  vec3 wxCell = vRest * 175.0;
  vec3 wxAt = floor( wxCell );
  float wxPick = wxHash( wxAt );
  float wxDot = 1.0 - smoothstep( 0.18, 0.46, length( fract( wxCell ) - 0.5 - 0.22 * ( vec3( wxHash( wxAt + 7.0 ), wxHash( wxAt + 13.0 ), wxHash( wxAt + 29.0 ) ) - 0.5 ) ) );
  float wxLie = smoothstep( -0.15, 0.75, wxUp );
  float wxFleck = wxDot * step( wxPick, uDamp.y * ( 0.03 + 0.34 * wxLie ) );
  float wxCrust = smoothstep( 0.50, 0.78, wxPatch * 0.8 + 0.35 * wxNoise( vRest * 190.0 ) ) * smoothstep( 0.35, 0.9, wxUp ) * smoothstep( 0.35, 1.0, uDamp.y );
  float wxSnow = wxOn * clamp( 0.8 * wxFleck + 0.6 * wxCrust, 0.0, 0.85 );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.66, 0.69, 0.72 ), wxSnow );
  roughnessFactor = mix( roughnessFactor, 0.95, wxSnow );
}`,
      );
  };
  mat.customProgramCacheKey = () => `${key}|weather${hair ? '-hair' : ''}`;
}

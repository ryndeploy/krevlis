import * as THREE from 'three';

/**
 * Less to draw, the same picture (2026-12-24, user: still lags; a 164 Hz screen leaves 6 ms a frame).
 *
 * three.js writes the sum of all lamps out one after another, lamp by lamp, in full: 40 of them in the tenement. That
 * took the browser over ten seconds to make into shaders, and every pixel then worked out lamps that do not reach it.
 * Only the lamps with a shadow need it written out; the others are now a real loop that passes over a lamp out of
 * reach (it adds exactly nothing: compared pixel by pixel). Made in 4.5 s instead of 11.
 *
 * (2026-12-27) A lamp behind the surface adds exactly nothing either, and a lamp with a shadow is now worked out only
 * where it reaches: the torch was, over the whole picture, for its one circle of light.
 */
export function loopLamps(): void {
  const chunk = THREE.ShaderChunk as Record<string, string>;
  const END = '#pragma unroll_loop_end';
  const rest = (kind: 'Point' | 'Spot'): void => {
    const K = kind.toUpperCase();
    const k = kind.toLowerCase();
    const head = `for ( int i = 0; i < NUM_${K}_LIGHTS; i ++ ) {`;
    const src = chunk.lights_fragment_begin;
    const at = src.indexOf(head);
    const end = src.indexOf(END, at);
    if (at < 0 || end < 0) return; // another three.js: left as it is, only slower
    const loop = `
	for ( int i = NUM_${K}_LIGHT_SHADOWS; i < NUM_${K}_LIGHTS; i ++ ) {
		vec3 toLamp = ${k}Lights[ i ].position - geometryPosition;
		float reach = ${k}Lights[ i ].distance;
		if ( reach > 0.0 && dot( toLamp, toLamp ) >= reach * reach ) continue;
		#ifndef USE_CLEARCOAT
		if ( dot( geometryNormal, toLamp ) <= 0.0 ) continue;
		#endif
		${k}Light = ${k}Lights[ i ];
		get${kind}LightInfo( ${k}Light, geometryPosition, directLight );
		if ( ! directLight.visible ) continue;
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
`;
    // the lamps with a shadow, still written out one by one
    const own = src.slice(at + head.length, end + END.length).replace('RE_Direct(', 'if ( directLight.visible ) RE_Direct(');
    chunk.lights_fragment_begin = src.slice(0, at) + head.replace(`NUM_${K}_LIGHTS`, `NUM_${K}_LIGHT_SHADOWS`) + own + loop + src.slice(end + END.length);
  };
  if (chunk.lights_fragment_begin.includes('float reach')) return;
  rest('Point');
  rest('Spot'); // no lamp here throws a picture (SpotLight.map)
}

/**
 * Shadows of ceiling lamps, drawn again only when something they fall from has moved, appeared or gone. A lamp's shadow is
 * six pictures of the room; drawing the station's two every frame was more than half of all it drew.
 */
export class StillShadows {
  private readonly lamps: (THREE.PointLight | THREE.DirectionalLight)[] = [];
  private last = NaN;
  private wait = 0;

  constructor(private root: THREE.Object3D) {
    root.traverse((o) => {
      const l = o as THREE.PointLight;
      if (!(l.isPointLight || (o as THREE.DirectionalLight).isDirectionalLight) || !l.castShadow) return;
      l.shadow.autoUpdate = false;
      l.shadow.needsUpdate = true;
      this.lamps.push(l);
    });
  }

  /** The next frame draws them again: everything that throws one has to be there. */
  get due(): boolean {
    return this.lamps.some((l) => l.shadow.needsUpdate);
  }

  /** Every frame; `moving`: something is on the move now (a door), so do not wait for the next look (4 a second). */
  update(dt: number, moving: boolean): void {
    this.wait -= dt;
    if (this.wait > 0 && !moving) return;
    this.wait = 0.25;
    let h = 0;
    const add = (o: THREE.Object3D): void => {
      // not what a hand holds: the desk sergeant's pen, writing, had both lamps drawn again all the time
      if (!o.visible || (o as THREE.Bone).isBone) return;
      if ((o as THREE.Mesh).isMesh && o.castShadow && o.layers.mask) {
        const e = o.matrixWorld.elements;
        h = (h * 31 + o.id + Math.round((e[12] * 7 + e[13] * 11 + e[14] * 13 + e[0] * 17 + e[2] * 19 + e[5] * 23) * 1000)) % 1e12;
      }
      for (const c of o.children) add(c);
    };
    add(this.root);
    if (h === this.last && !moving) return;
    this.last = h;
    for (const l of this.lamps) l.shadow.needsUpdate = true;
  }
}

import type { AssetDef } from '../../game/assets';

/**
 * Chapter 1 external models (public/assets/models/).
 * A missing file is fine: the code-built stand-in stays and the miss is reported.
 * Set `placeholder: false` only once the file is the final, approved asset.
 */
export const CH01_ASSETS: AssetDef[] = [
  // Nathan Cole under the sheet + blood decals. Origin at (0,0,0) in Blender; placed here.
  { id: 'victim', file: 'victim_body.glb', position: [-3.1, 0, 3.15], rotationY: 0.08, placeholder: true, replaces: 'body' },
  // folding police barricades in front of the tape at the north end of the corridor
  { id: 'barricadeA', file: 'barricade.glb', position: [-0.5, 0, 0.66], rotationY: 0.07, placeholder: true },
  { id: 'barricadeB', file: 'barricade.glb', position: [0.52, 0, 0.8], rotationY: -0.13, placeholder: true },
];

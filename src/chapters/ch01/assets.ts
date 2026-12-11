import type { AssetDef } from '../../game/assets';

/**
 * Chapter 1 external models (public/assets/models/).
 * A missing file is fine: the code-built stand-in stays and the miss is reported.
 * Set `placeholder: false` only once the file is the final, approved asset.
 */
export const CH01_ASSETS: AssetDef[] = [
  // Nathan Cole under the sheet + blood decals. Origin at (0,0,0) in Blender; placed here.
  { id: 'victim', file: 'victim_body.glb', position: [-3.1, 0, 3.15], rotationY: 0.08, placeholder: true, replaces: 'body' },
];

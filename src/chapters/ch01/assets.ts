import type { AssetDef } from '../../game/assets';

/**
 * Chapter 1 external models (public/assets/models/).
 * A missing file is fine: the code-built stand-in stays and the miss is reported.
 * Set `placeholder: false` only once the file is the final, approved asset.
 */
export const CH01_ASSETS: AssetDef[] = [
  // Nathan Cole under the sheet + blood decals. Origin at (0,0,0) in Blender; placed here.
  { id: 'victim', file: 'victim_body.glb', position: [-3.6, 0, 3.15], rotationY: 0.08, placeholder: false, replaces: 'body' },
  // furniture stand-ins (tools/blender/furniture_ch01.py). Built in game coordinates, so no offset.
  { id: 'furn-bedroom', file: 'furniture_bedroom.glb', placeholder: false, replaces: 'bedroom' },
  { id: 'furn-living', file: 'furniture_living.glb', placeholder: false, replaces: 'living' },
  { id: 'furn-kitchen', file: 'furniture_kitchen.glb', placeholder: false, replaces: 'kitchen' },
  { id: 'furn-bath', file: 'furniture_bath.glb', placeholder: false, replaces: 'bath' },
  // two-door fridge: doors are DOOR_* nodes with the origin on the hinge, food is ITEM_* (props.ts bindModel)
  { id: 'fridge', file: 'fridge_ch01.glb', placeholder: false, replaces: 'fridge' },
  // bedroom door (open into the bedroom), bathroom door (open into the living room), casings, shoe cabinet
  { id: 'furn-doors', file: 'furniture_doors.glb', placeholder: false },
  // small props built at their origin as PROP_<id> (recorder, cups, phone, ID card, photo, lamp, newspapers);
  // the game clones each into the code prop's place and paints its SKIN_* planes (props.ts swapInProps)
  { id: 'props', file: 'props_ch01.glb', placeholder: false },
  // Nathan's work boots by the front door and the sneakers he toed off by the sofa (tools/blender/shoes_ch01.py):
  // a pair each, left and right, standing on the floor / the rug. Shoes stay on in this home: no slippers.
  { id: 'shoes', file: 'shoes_ch01.glb', placeholder: false },
  // loose pieces that fill the empty corners; they replace nothing
  { id: 'furn-extra', file: 'furniture_extra.glb', placeholder: false },
];

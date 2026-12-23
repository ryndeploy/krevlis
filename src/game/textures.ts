import * as THREE from 'three';

/**
 * Every picture file is downloaded and put on the graphics card once, however many materials use it (2026-12-24, user:
 * less memory, the same ones shared). Each load gives a texture of its own, with its own repeat and wrapping, over one
 * shared Source: three.js uploads a Source once per format and wrapping. Before, the snowy pavement alone was up there
 * nine times. The pictures the models share (assets/models/tex, tools/pack_models.py) come through here too.
 */
class SharedTextureLoader extends THREE.Loader<THREE.Texture> {
  load(url: string, onLoad?: (t: THREE.Texture) => void, _onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void): THREE.Texture {
    // a picture inside a model: its address is made up for that one load, so there is nothing to share
    if (/^(blob|data):/.test(url)) return new THREE.TextureLoader(this.manager).load(url, onLoad, undefined, onError);
    let e = pictures.get(url);
    if (!e) {
      const base = new THREE.Texture();
      e = { base, ready: new THREE.TextureLoader().loadAsync(url).then((t) => {
        base.source.data = t.image;
        base.source.needsUpdate = true;
      }) };
      pictures.set(url, e);
      e.ready.catch(() => pictures.delete(url)); // a failed download may be tried again
    }
    const t = e.base.clone();
    e.ready.then(() => {
      t.version++; // (needsUpdate would also send the shared picture up again)
      onLoad?.(t);
    }, (err: unknown) => (onError ? onError(err) : console.error(`[textures] ${url} failed to load`, err)));
    return t;
  }
}
const pictures = new Map<string, { base: THREE.Texture; ready: Promise<void> }>();

export const textures = new SharedTextureLoader();

/**
 * The demo's file reader. The page that hosts the demo forbids every fetch (`connect-src 'none'`), its own files and
 * data: addresses included, but it still runs its own scripts. So the demo build (tools/demo_build.ts) wraps each model
 * and recording as a small script beside it, `<file>.js`, which leaves the file's base64 on `window.__krevlisPack`
 * under the file's name; this loads that script and gives the bytes back.
 */
type Box = Record<string, string>;
const box = (): Box => ((window as unknown as { __krevlisPack?: Box }).__krevlisPack ??= {});

function decode(b64: string): ArrayBuffer {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}

export function loadPacked(url: string): Promise<ArrayBuffer> {
  if (!url) return Promise.reject(new Error('no file'));
  // the smallest recordings are written into the code itself
  if (url.startsWith('data:')) return Promise.resolve(decode(url.slice(url.indexOf(',') + 1)));
  const name = url.slice(url.lastIndexOf('/') + 1);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${url}.js`;
    s.onload = () => {
      s.remove();
      const b64 = box()[name];
      delete box()[name];
      if (b64) resolve(decode(b64));
      else reject(new Error(`${name}: empty`));
    };
    s.onerror = () => {
      s.remove();
      reject(new Error(`${name}: not loaded`));
    };
    document.head.append(s);
  });
}

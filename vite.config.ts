import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/**
 * The claude.ai artifact host won't serve .glb, so the artifact build rewrites
 * every model into an embedded glTF saved as .gltf.json (GLTFLoader sniffs the
 * content, not the extension). src/game/assets.ts asks for that name in this mode.
 */
function glbToGltfJson(outDir: string): Plugin {
  return {
    name: 'glb-to-gltf-json',
    apply: 'build',
    closeBundle() {
      const dir = join(outDir, 'assets', 'models');
      let files: string[];
      try {
        files = readdirSync(dir).filter((f) => f.endsWith('.glb'));
      } catch {
        return;
      }
      for (const f of files) {
        const buf = readFileSync(join(dir, f));
        // GLB: 12-byte header, then chunks [length u32][type u32][data]
        let off = 12;
        let json: Record<string, unknown> | null = null;
        let bin: Buffer | null = null;
        while (off < buf.length) {
          const len = buf.readUInt32LE(off);
          const type = buf.readUInt32LE(off + 4);
          const data = buf.subarray(off + 8, off + 8 + len);
          if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8'));
          else if (type === 0x004e4942) bin = data;
          off += 8 + len;
        }
        if (!json) throw new Error(`${f}: no JSON chunk`);
        const buffers = json.buffers as { byteLength: number; uri?: string }[] | undefined;
        if (bin && buffers?.[0]) buffers[0].uri = `data:application/octet-stream;base64,${bin.toString('base64')}`;
        writeFileSync(join(dir, f.replace(/\.glb$/, '.gltf.json')), JSON.stringify(json));
        rmSync(join(dir, f));
      }
    },
  };
}

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const now = new Date();
const buildId = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'artifact' ? [glbToGltfJson('dist-artifact')] : [],
  server: { host: true },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_ID__: JSON.stringify(buildId),
  },
  resolve: {
    // the claude.ai artifact sandbox only loads fonts from Google Fonts
    alias: mode === 'artifact' ? [{ find: /^\.\/fonts$/, replacement: fileURLToPath(new URL('./src/fonts.cdn.ts', import.meta.url)) }] : [],
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    outDir: mode === 'artifact' ? 'dist-artifact' : 'dist',
  },
}));

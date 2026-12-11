import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/**
 * The claude.ai artifact host won't serve .glb, and its page may fetch only
 * its own files (no data: or blob: fetches). So the artifact build wraps each
 * model as {"glb": "<base64>"} in a .glb.json file; src/game/assets.ts fetches
 * that, decodes it in memory and parses it.
 */
function glbToJson(outDir: string): Plugin {
  return {
    name: 'glb-to-json',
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
        const glb = readFileSync(join(dir, f)).toString('base64');
        writeFileSync(join(dir, `${f}.json`), JSON.stringify({ glb }));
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
  plugins: mode === 'artifact' ? [glbToJson('dist-artifact')] : [],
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

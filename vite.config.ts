import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const now = new Date();
const buildId = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;

export default defineConfig(({ mode }) => ({
  base: './',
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

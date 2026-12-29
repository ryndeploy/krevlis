import { readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Plugin } from 'vite';

const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

/**
 * Takes what the game never opens out of the build's own output (2026-12-30, user request): code that index.html does
 * not lead to (the older CHAPTER 02, bundled although switched off) with the recordings only it plays, and models no
 * code names. The originals in src/ and public/ are not touched. The pictures and licences beside the models stay.
 */
export function dropUnused(outDir: string): Plugin {
  return {
    name: 'drop-unused',
    apply: 'build',
    closeBundle() {
      const models = join(outDir, 'assets', 'models');
      const all = walk(outDir);
      const bundled = all.filter((f) => !f.startsWith(models));
      const text = (f: string) => (/\.(js|css|html)$/.test(f) ? readFileSync(f, 'utf8') : '');
      // a file is in use when one already in use names it
      const used = new Set([join(outDir, 'index.html')]);
      for (const f of used) {
        const code = text(f);
        for (const g of bundled) if (code.includes(basename(g))) used.add(g);
      }
      const code = [...used].map(text).join('\n');
      const gone = all.filter((f) => (f.startsWith(models) ? f.endsWith('README.md') || (f.endsWith('.glb') && !code.includes(basename(f))) : !used.has(f)));
      const mb = gone.reduce((n, f) => n + statSync(f).size, 0) / 1e6;
      for (const f of gone) rmSync(f);
      if (gone.length) console.log(`drop-unused: ${gone.length} files, ${mb.toFixed(1)} MB (${gone.map((f) => basename(f)).join(', ')})`);
    },
  };
}

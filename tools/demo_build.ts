import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { licenceUrl, SOUND_CREDITS } from '../src/scenes/title/soundCredits';

/**
 * The CHAPTER 01 demo (`npm run build:demo`), made for a game site that plays an uploaded ZIP inside a frame.
 * After the normal bundling (the code behind `!__DEMO__` is already gone) this works on the output folder only:
 *   1. fonts: .woff out, and of the .woff2 slices only those holding a character the demo can show (ko and en);
 *   2. models and recordings: each wrapped as `<file>.js`, because that site forbids fetch (src/demo/packed.ts);
 *   3. files nothing names any more: out (the models, pictures and sounds of the parts left out);
 *   4. the licences of what is in it, in licenses/;
 *   5. the site's limits checked, and the ZIP written to release/.
 * The originals in public/ and src/ are never touched.
 */
const LIMIT = { zip: 50e6, open: 100e6, files: 600 };
const ZIP = 'release/KREVLIS_CHAPTER01_demo.zip';

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

/** Every character written in the code and pages, and ASCII and Latin-1 whole. */
function lettersOf(texts: string[]): Set<number> {
  const set = new Set<number>();
  for (let c = 0x20; c < 0x100; c++) set.add(c);
  for (const t of texts) {
    for (const ch of t) set.add(ch.codePointAt(0)!);
    for (const m of t.matchAll(/\\u\{?([0-9a-fA-F]{4,6})\}?/g)) set.add(parseInt(m[1], 16));
  }
  return set;
}

function covers(range: string, letters: Set<number>): boolean {
  for (const part of range.split(',')) {
    const m = /U\+([0-9a-f?]+)(?:-([0-9a-f]+))?/i.exec(part.trim());
    if (!m) continue;
    const a = parseInt(m[1].replace(/\?/g, '0'), 16);
    const b = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, 'f'), 16);
    for (let c = a; c <= b; c++) if (letters.has(c)) return true;
  }
  return false;
}

function trimFonts(css: string, letters: Set<number>): string {
  return css.replace(/@font-face\s*\{[^}]*\}/g, (face) => {
    const range = /unicode-range:([^;}]+)/i.exec(face)?.[1];
    if (range && !covers(range, letters)) return '';
    return face.replace(/,\s*url\((?:[^)]*\.woff|[\"']?data:font\/woff;[^)]*)\)\s*format\(["']?woff["']?\)/g, '');
  });
}

/** people_anims.glb holds a clip for each person: only those of the people in the demo stay named in it. */
function clipsOf(glb: Buffer, who: string[]): Buffer {
  const len = glb.readUInt32LE(12);
  const j = JSON.parse(glb.subarray(20, 20 + len).toString('utf8')) as { animations?: { name?: string }[] };
  j.animations = j.animations?.filter((a) => who.some((w) => a.name?.startsWith(`${w}_`)));
  let text = Buffer.from(JSON.stringify(j));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const rest = glb.subarray(20 + len);
  const head = Buffer.from(glb.subarray(0, 20));
  head.writeUInt32LE(20 + text.length + rest.length, 8);
  head.writeUInt32LE(text.length, 12);
  return Buffer.concat([head, text, rest]);
}

/** A plain ZIP (deflate), index.html at the top. */
function zipOf(dir: string, files: string[]): Buffer {
  const body: Buffer[] = [];
  const index: Buffer[] = [];
  let at = 0;
  for (const f of files) {
    const name = Buffer.from(relative(dir, f).replace(/\\/g, '/'));
    const raw = readFileSync(f);
    const packed = deflateRawSync(raw, { level: 9 });
    const h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0);
    h.writeUInt16LE(0x800, 2); // names in UTF-8
    h.writeUInt16LE(8, 4);
    h.writeUInt16LE(0, 6);
    h.writeUInt16LE(0x21, 8); // 1980-01-01: the same files give the same ZIP
    h.writeUInt32LE(crc32(raw), 10);
    h.writeUInt32LE(packed.length, 14);
    h.writeUInt32LE(raw.length, 18);
    h.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), h, name]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(at, 10);
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, tail, name);
    body.push(local, packed);
    at += local.length + packed.length;
  }
  const dirBytes = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dirBytes.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...body, dirBytes, end]);
}

/** The licences that must travel with the files: the fonts (OFL, Apache), three.js (MIT), the recordings (CC BY, CC0). */
function licences(dir: string, css: string): void {
  mkdirSync(join(dir, 'licenses'), { recursive: true });
  const fonts = readdirSync('node_modules/@fontsource').filter((f) => css.includes(`/${f}-`) || css.includes(`(${f}-`));
  const parts = [
    ['three.js', 'node_modules/three/LICENSE'],
    ...fonts.map((f) => [`Font: ${f}`, `node_modules/@fontsource/${f}/LICENSE`]),
  ].map(([name, file]) => `${'='.repeat(78)}\n${name}\n${'='.repeat(78)}\n\n${readFileSync(file, 'utf8').trim()}\n`);
  const sounds = SOUND_CREDITS.map((s) => `${s.files}: "${s.title}" by ${s.by}, https://freesound.org/s/${s.id}/\n  ${s.licence}, https://${licenceUrl(s.licence)}/`);
  parts.push(`${'='.repeat(78)}\nRecordings\n${'='.repeat(78)}\n\nFrom Freesound. All were cut, filtered and levelled for KREVLIS.\n\n${sounds.join('\n')}\n`);
  writeFileSync(join(dir, 'licenses', 'THIRD-PARTY.txt'), parts.join('\n'));
}

export function demoBuild(outDir: string): Plugin {
  return {
    name: 'krevlis-demo',
    apply: 'build',
    transformIndexHtml: (html) => html.replace(/\s*<meta name="claude:search"[^>]*>/, ''),
    closeBundle() {
      const all = walk(outDir);
      const isText = (f: string) => /\.(html|js|css)$/.test(f);
      const texts = all.filter((f) => /\.(html|js)$/.test(f)).map((f) => readFileSync(f, 'utf8'));
      const letters = lettersOf(texts);
      let allCss = '';
      for (const f of all.filter((x) => x.endsWith('.css'))) {
        const css = trimFonts(readFileSync(f, 'utf8'), letters);
        writeFileSync(f, css);
        allCss += css;
      }

      // out: what no code, style or kept model names (a model names the pictures it shares in models/tex)
      const code = [...texts, allCss].join('\n');
      const models = all.filter((f) => f.endsWith('.glb') && code.includes(basename(f)));
      const inModels = models.map((f) => {
        const b = readFileSync(f);
        return b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8');
      }).join('\n');
      const licence = (f: string) => {
        const m = /[\\/]licenses[\\/](.+)$/.exec(f)?.[1];
        return !!m && (m === 'Unreal-Engine-EULA.txt' || models.some((k) => m === basename(k).replace('.glb', '-NOTICE.txt')));
      };
      for (const f of all)
        if (!isText(f) && !models.includes(f) && !code.includes(basename(f)) && !inModels.includes(basename(f)) && !licence(f)) rmSync(f);

      // models and recordings as scripts
      for (const f of walk(outDir).filter((x) => /\.(glb|mp3)$/.test(x))) {
        const name = basename(f);
        const raw = name === 'people_anims.glb' ? clipsOf(readFileSync(f), ['guard']) : readFileSync(f);
        writeFileSync(`${f}.js`, `(window.__krevlisPack??={})[${JSON.stringify(name)}]="${raw.toString('base64')}"`);
        rmSync(f);
      }
      licences(outDir, allCss);

      const files = walk(outDir).sort((a, b) => Number(dirname(b) === outDir) - Number(dirname(a) === outDir) || a.localeCompare(b));
      const open = files.reduce((n, f) => n + statSync(f).size, 0);
      const zip = zipOf(outDir, files);
      mkdirSync(dirname(ZIP), { recursive: true });
      writeFileSync(ZIP, zip);
      const mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`;
      const kinds = new Map<string, [number, number]>();
      for (const f of files) {
        const k = /\.(?:glb|mp3)\.js$/.exec(f)?.[0] ?? /\.[^.]+$/.exec(f)?.[0] ?? '';
        const e = kinds.get(k) ?? [0, 0];
        kinds.set(k, [e[0] + 1, e[1] + statSync(f).size]);
      }
      console.log(`\n${ZIP}: ${mb(zip.length)}, opened ${mb(open)}, ${files.length} files, ${letters.size} letters`);
      for (const [k, [n, s]] of [...kinds].sort((a, b) => b[1][1] - a[1][1])) console.log(`  ${k.padEnd(9)} ${String(n).padStart(4)}  ${mb(s)}`);
      if (zip.length > LIMIT.zip || open > LIMIT.open || files.length > LIMIT.files) throw new Error('the demo is over the site’s limits (50 MB ZIP, 100 MB opened, 600 files)');
    },
  };
}

/**
 * Aaron's recorded lines (2026-12-14), found by their English text: every file in assets/voice/aaron is named after
 * the line it says (lower case, anything but letters and digits as "_", at most 48 characters; see voiceSlug).
 * A line whose English text changes loses its recording until the file is made again (it then plays silent, as
 * Aaron's lines did before).
 */
const FILES = import.meta.glob('../assets/voice/aaron/*.mp3', { eager: true, import: 'default' }) as Record<string, string>;

const BY_SLUG = new Map(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -4), url]));

export function voiceSlug(en: string): string {
  return en
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 48);
}

/** The recording of one of Aaron's lines, by its English text. */
export function aaronVoice(en: string): string | undefined {
  return BY_SLUG.get(voiceSlug(en));
}

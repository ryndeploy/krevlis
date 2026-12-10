import { h } from '../core/stage';

/** The KREVLIS wordmark: letters as spans so single glyphs can sit off, R torn. */
export function buildLogo(className = 'logo'): HTMLElement {
  return h(
    'h1',
    { class: className, 'aria-label': 'KREVLIS' },
    [...'KREVLIS'].map((c, i) =>
      h('span', { class: `logo-ch logo-ch-${i}`, text: c, 'data-ch': c }, [
        // the torn R: a displaced middle scanline band (see .logo-tear)
        i === 1 ? h('span', { class: 'logo-tear', text: c, 'aria-hidden': 'true' }) : null,
      ]),
    ),
  );
}

import { h, input, sleep } from '../core/stage';
import { t } from '../i18n';

/** Web fallback for EXIT: a browser tab cannot close itself. */
export async function showExitScreen(stage: HTMLElement): Promise<void> {
  const root = h('div', { class: 'exit-screen' }, [
    h('div', { class: 'exit-tag', text: 'END OF TAPE' }),
    h('h2', { class: 'exit-title', text: t('exit.title') }),
    h('p', { class: 'exit-body', text: t('exit.body') }),
    h('p', { class: 'exit-restart', text: t('exit.restart') }),
  ]);
  stage.append(root);
  requestAnimationFrame(() => root.classList.add('is-on'));
  await sleep(900);
  await new Promise<void>((resolve) => input.onceAny(resolve));
  root.classList.remove('is-on');
  await sleep(500);
  root.remove();
}

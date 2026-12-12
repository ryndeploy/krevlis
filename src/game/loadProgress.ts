import { getLang } from '../i18n';

/**
 * One quiet line of loading progress over the black fade while a chapter starts: models, then the
 * GPU warm-up (textures, then shaders). Kept out of the shared strings file on purpose: it is only
 * a status readout.
 */
type Step = 'models' | 'textures' | 'shaders' | 'merge';

const LABEL: Record<Step, { ko: string; en: string }> = {
  models: { ko: '모델 불러오는 중', en: 'Loading models' },
  textures: { ko: '텍스처 준비 중', en: 'Preparing textures' },
  shaders: { ko: '그래픽 준비 중', en: 'Preparing graphics' },
  merge: { ko: '장면 정리 중', en: 'Building the scene' },
};

let el: HTMLElement | null = null;

export function showProgress(step: Step, done?: number, total?: number): void {
  if (!el) {
    el = document.createElement('div');
    el.id = 'load-progress';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  const label = LABEL[step][getLang() === 'ko' ? 'ko' : 'en'];
  el.textContent = total ? `${label}  ${done ?? 0} / ${total}` : label;
}

export function hideProgress(): void {
  el?.remove();
  el = null;
}

/**
 * Lets the browser paint the progress line before more blocking work. A background tab gets no
 * animation frames, so a timer caps the wait: switching tabs while loading must not pause the load.
 */
export function nextPaint(): Promise<void> {
  return new Promise((res) => {
    let done = false;
    const go = (): void => {
      if (!done) { done = true; setTimeout(res, 0); }
    };
    requestAnimationFrame(go);
    setTimeout(go, 100);
  });
}

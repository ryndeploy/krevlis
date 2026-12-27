import { h, input, type Layer } from '../../core/stage';
import { getLang } from '../../i18n';
import { audio } from '../../systems/audio';
import { licenceUrl, SOUND_CREDITS } from './soundCredits';

interface Block {
  role: { ko: string; en: string };
  names: string[];
}

/** The recordings whose makers must be named (CC BY), and one line for the rest (CC0). */
const recordings = (lang: 'ko' | 'en'): string[] => {
  const by = SOUND_CREDITS.filter((s) => s.licence !== 'CC0 1.0');
  return [
    ...by.map((s) => `“${s.title}” — ${s.by}, freesound.org/s/${s.id}, ${s.licence}`),
    ...[...new Set(by.map((s) => s.licence))].map((l) => `${l} — ${licenceUrl(l)}`),
    lang === 'ko' ? '그 밖의 녹음 — Freesound, CC0 1.0' : 'Other recordings — Freesound, CC0 1.0',
    lang === 'ko' ? '모든 녹음은 게임에 맞게 자르고 다듬음' : 'All recordings were cut and processed for the game',
  ];
};

const credits = (lang: 'ko' | 'en'): Block[] => [
  { role: { ko: '기획 · 시나리오 · 개발', en: 'Design · Story · Development' }, names: ['은룡'] },
  { role: { ko: '게임 엔진 / 렌더링', en: 'Engine / Rendering' }, names: ['three.js — MIT License', 'Vite — MIT License'] },
  {
    role: { ko: '서체', en: 'Typefaces' },
    names: [
      'Cormorant Garamond — Christian Thalmann, SIL OFL 1.1',
      'Noto Serif KR — Google, Adobe, SIL OFL 1.1',
      'IBM Plex Mono — IBM, SIL OFL 1.1',
      'Special Elite — Astigmatic, Apache License 2.0',
      'Nanum Gothic Coding · Nanum Pen Script · Nanum Brush Script — NAVER, SIL OFL 1.1',
      'Gaegu — JIKJI SOFT, SIL OFL 1.1',
      'Gamja Flower — YoonDesign, SIL OFL 1.1',
      'Permanent Marker — Font Diner, Apache License 2.0',
      'Caveat — Pablo Impallari, SIL OFL 1.1',
    ],
  },
  {
    role: { ko: '음악 · 효과음 · 환경음', en: 'Music · Sound · Ambience' },
    names:
      lang === 'ko'
        ? ['Web Audio API로 실시간 합성']
        : ['Synthesised in real time with the Web Audio API'],
  },
  {
    role: { ko: '녹음 효과음', en: 'Recorded effects' },
    names: recordings(lang),
  },
  {
    role: { ko: '음성', en: 'Voices' },
    names: [lang === 'ko' ? 'ElevenLabs로 만든 AI 음성' : 'AI voices made with ElevenLabs'],
  },
  {
    role: { ko: '배경 · 텍스처', en: 'Environment · Textures' },
    names:
      lang === 'ko'
        ? ['텍스처 — 절차적 생성', '인물 실루엣 — AI 생성 이미지(Canva) 기반 가공', '오프닝 증거 사진 · 종이 · 벽 — AI 생성 이미지(GPT 이미지) 기반 가공 · 실존 인물 아님']
        : [
            'Textures — procedurally generated',
            'Figure silhouettes — processed from AI-generated images (Canva)',
            'Opening evidence photos · paper · wall — processed from AI-generated images (GPT Image); no real persons',
          ],
  },
  {
    role: { ko: '인물 모델', en: 'Character models' },
    names:
      lang === 'ko'
        ? [
            '에런 밀러의 머리 · 옷 — Tripo로 제작',
            '에런 밀러의 손 · 뼈대 — Epic Games MetaHuman (Unreal Engine EULA)',
            '로비 경비원의 얼굴 · 몸 — Epic Games MetaHuman (Unreal Engine EULA)',
            // the CHAPTER 01 demo has none of these three
            ...(__DEMO__ ? [] : ['경찰서 경사 · 제분소 경비원 · 월트 쿠퍼의 얼굴 · 몸 — Epic Games MetaHuman (Unreal Engine EULA)']),
            '동작 — Adobe Mixamo',
            'KREVLIS uses Unreal® Engine. Unreal® is a trademark or registered trademark of Epic Games, Inc. in the United States of America and elsewhere.',
            'Unreal® Engine, Copyright 1998 – 2026, Epic Games, Inc. All rights reserved.',
            '위 Epic Games 자료는 어떠한 보증도 없이 있는 그대로 제공되며, Epic Games는 이 게임에 대해 책임지지 않습니다.',
          ]
        : [
            'Aaron Miller’s head · clothes — made with Tripo',
            'Aaron Miller’s hands · skeleton — Epic Games MetaHuman (Unreal Engine EULA)',
            'The lobby guard’s face · body — Epic Games MetaHuman (Unreal Engine EULA)',
            ...(__DEMO__ ? [] : ['The desk sergeant’s, the mill guard’s and Walt Cooper’s face · body — Epic Games MetaHuman (Unreal Engine EULA)']),
            'Motion — Adobe Mixamo',
            'KREVLIS uses Unreal® Engine. Unreal® is a trademark or registered trademark of Epic Games, Inc. in the United States of America and elsewhere.',
            'Unreal® Engine, Copyright 1998 – 2026, Epic Games, Inc. All rights reserved.',
            'The Epic Games material above is provided as is, without warranty of any kind; Epic Games accepts no liability for this game.',
          ],
  },
];

/** Full-screen scrolling credits. Any key / click returns. */
export class CreditsPanel implements Layer {
  private root: HTMLElement;
  private onDone: () => void;

  constructor(parent: HTMLElement, onDone: () => void) {
    this.onDone = onDone;
    const lang = getLang();
    const roll = h('div', { class: 'credits-roll' }, [
      h('div', { class: 'credits-logo', text: 'KREVLIS' }),
      h('div', { class: 'credits-tag', text: lang === 'ko' ? '심리 공포 · 형사 추리' : 'Psychological horror · Detective mystery' }),
      ...credits(lang).flatMap((b) => [
        h('div', { class: 'credits-role', text: b.role[lang] }),
        ...b.names.map((n) => h('div', { class: 'credits-name', text: n })),
      ]),
      h('div', { class: 'credits-end', text: lang === 'ko' ? '범인을 찾는 동안, 자신의 판단까지 의심하게 만들어라.' : 'While you hunt the killer, learn to doubt your own judgement.' }),
      h('div', { class: 'credits-copy', text: '© 2026 은룡' }),
    ]);
    this.root = h('div', { class: 'credits' }, [roll, h('div', { class: 'credits-hint', 'data-i18n': 'hint.back' })]);
    this.root.querySelector<HTMLElement>('.credits-hint')!.textContent = lang === 'ko' ? 'ESC 뒤로' : 'ESC Back';
    this.root.addEventListener('click', () => this.close());
    roll.addEventListener('animationend', () => this.close(false));
    parent.append(this.root);
    input.push(this);
    requestAnimationFrame(() => this.root.classList.add('is-open'));
  }

  private close(sound = true): void {
    if (!this.root.isConnected || !input.isTop(this)) return;
    if (sound) audio.back();
    input.remove(this);
    this.root.classList.remove('is-open');
    setTimeout(() => this.root.remove(), 500);
    this.onDone();
  }

  onKey(e: KeyboardEvent): boolean {
    if (['Escape', 'Backspace', 'Enter', 'Space', 'NumpadEnter'].includes(e.code)) this.close();
    return true;
  }
}

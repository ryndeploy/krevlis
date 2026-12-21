import { h, input, type Layer, onHover } from '../core/stage';
import { applyI18n, getLang, t, type StringKey } from '../i18n';
import { audio } from '../systems/audio';
import { formatPlayTime, listSaves, SLOT_IDS, type SaveRecord, type SlotId } from '../systems/save';
import { confirmDialog, toast } from '../ui/dialog';
import { MenuList } from '../ui/menuList';
import { Panel } from '../ui/panel';

export interface PauseActions {
  resume(): void;
  save(slot: SlotId): Promise<boolean>;
  /** False while saving is not allowed (a talk, a ride, a form, a cut scene): only the save entry is greyed out. Left out = always allowed. */
  canSave?: () => boolean;
  openCase(): Panel;
  openSettings(): Panel;
  toTitle(): void;
}

/**
 * ESC menu during play. Every entry does what it says: save writes a real
 * slot, settings opens the same panel as the title, quit asks first.
 */
export class PauseMenu implements Layer {
  private root: HTMLElement;
  private menu: MenuList;
  private sub: Panel | null = null;
  private closed = false;

  constructor(
    private parent: HTMLElement,
    private act: PauseActions,
  ) {
    this.menu = new MenuList(
      [
        { id: 'resume', label: 'pause.resume', onSelect: () => this.close() },
        { id: 'save', label: 'pause.save', disabled: act.canSave ? !act.canSave() : false, onSelect: () => this.openSub(new SavePanel(this.root, (s) => this.act.save(s))) },
        { id: 'case', label: 'pause.case', onSelect: () => this.openSub(this.act.openCase()) },
        { id: 'settings', label: 'menu.settings', onSelect: () => this.openSub(this.act.openSettings()) },
        { id: 'title', label: 'pause.toTitle', onSelect: () => void this.quit() },
      ],
      'menu menu--pause',
    );
    this.menu.onBack = () => this.close(false);
    this.root = h('div', { class: 'pause' }, [
      h('div', { class: 'pause-head' }, [h('div', { class: 'pause-file', text: 'CASE 0214-K' }), h('h2', { class: 'pause-title', i18n: 'pause.title' })]),
      this.menu.el,
    ]);
    applyI18n(this.root);
  }

  open(): void {
    this.parent.append(this.root);
    input.push(this);
    input.push(this.menu);
    requestAnimationFrame(() => this.root.classList.add('is-open'));
  }

  private openSub(p: Panel): void {
    this.sub = p;
    this.root.classList.add('has-sub');
    p.onClose = () => {
      this.sub = null;
      this.root.classList.remove('has-sub');
    };
    p.open();
  }

  private async quit(): Promise<void> {
    const ok = await confirmDialog(this.parent, 'confirm.toTitle.title', 'confirm.toTitle.body');
    if (!ok) return;
    this.close(false, false);
    this.act.toTitle();
  }

  close(sound = true, resume = true): void {
    if (this.closed) return;
    this.closed = true;
    if (sound) audio.back();
    this.sub?.close(false);
    input.remove(this.menu);
    input.remove(this);
    this.root.classList.remove('is-open');
    window.setTimeout(() => this.root.remove(), 220);
    if (resume) this.act.resume();
  }

  get isClosed(): boolean {
    return this.closed;
  }

  // the menu layer sits above this one; this only catches what it lets through
  onKey(): boolean {
    return true;
  }
}

/** Manual save into slot 1–5 (there is no autosave). */
class SavePanel extends Panel {
  private slots: SlotId[] = [...SLOT_IDS];
  private records = new Map<SlotId, SaveRecord>();
  private cards: HTMLElement[] = [];
  private index = 0;
  private busy = false;

  constructor(
    parent: HTMLElement,
    private doSave: (slot: SlotId) => Promise<boolean>,
  ) {
    super(parent, 'save.title', 'save.subtitle', 'ARCHIVE — B2', ['hint.nav', 'hint.select', 'hint.back']);
    void this.refresh();
  }

  private async refresh(): Promise<void> {
    const all = await listSaves();
    this.records = new Map(all.map((r) => [r.slot as SlotId, r]));
    const fmt = new Intl.DateTimeFormat(getLang() === 'ko' ? 'ko-KR' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
    this.cards = this.slots.map((slot, i) => {
      const rec = this.records.get(slot);
      const card = h('div', { class: `slot${rec ? '' : ' is-empty'}`, role: 'button' }, [
        h('div', { class: 'slot-no', text: slot.slice(-1).padStart(2, '0') }),
        h('div', { class: 'slot-main' }, [
          h('div', { class: 'slot-name', text: `${t('load.slot')} ${slot.slice(-1)}` }),
          h('div', { class: `slot-chapter${rec ? '' : ' slot-chapter--empty'}`, text: rec ? t(`chapter.${rec.state.chapter}` as StringKey) : t('load.empty') }),
        ]),
        rec
          ? h('div', { class: 'slot-meta' }, [h('div', { text: fmt.format(rec.updatedAt) }), h('div', { text: `${t('load.playtime')} ${formatPlayTime(rec.playTimeSec)}` })])
          : null,
      ]);
      onHover(card, () => {
        if (i === this.index) return;
        audio.hover();
        this.setIndex(i, false);
      });
      card.addEventListener('click', () => void this.pick(i));
      return card;
    });
    this.body.replaceChildren(...this.cards);
    this.setIndex(this.index, false);
  }

  private setIndex(i: number, sound: boolean): void {
    if (sound && i !== this.index) audio.move();
    this.index = i;
    this.cards.forEach((c, k) => c.classList.toggle('is-focused', k === i));
  }

  private async pick(i: number): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const slot = this.slots[i];
    if (this.records.has(slot)) {
      const ok = await confirmDialog(this.parent, 'confirm.saveOver.title', 'confirm.saveOver.body');
      if (!ok) {
        this.busy = false;
        return;
      }
    } else {
      audio.select();
    }
    const persistent = await this.doSave(slot);
    toast(this.root, persistent ? t('save.done') : t('save.failed'));
    await this.refresh();
    this.busy = false;
  }

  onKey(e: KeyboardEvent): boolean {
    const n = this.cards.length;
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        this.setIndex((this.index - 1 + n) % n, true);
        return true;
      case 'ArrowDown':
      case 'KeyS':
        this.setIndex((this.index + 1) % n, true);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        void this.pick(this.index);
        return true;
      case 'Escape':
      case 'Backspace':
        this.close();
        return true;
    }
    return true;
  }
}

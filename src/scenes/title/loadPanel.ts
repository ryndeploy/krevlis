import { h, onHover } from '../../core/stage';
import { getLang, t, type StringKey } from '../../i18n';
import { audio } from '../../systems/audio';
import { deleteSave, formatPlayTime, listSaves, SLOT_IDS, type SaveRecord, type SlotId } from '../../systems/save';
import { confirmDialog } from '../../ui/dialog';
import { Panel } from '../../ui/panel';

export class LoadPanel extends Panel {
  private records = new Map<SlotId, SaveRecord>();
  private cards: HTMLElement[] = [];
  private index = 0;
  private busy = false;

  constructor(
    parent: HTMLElement,
    private onLoad: (rec: SaveRecord) => void,
    private onChanged: () => void,
  ) {
    super(parent, 'load.title', 'load.subtitle', 'ARCHIVE — B2', ['hint.nav', 'hint.select', 'hint.delete', 'hint.back']);
    void this.refresh();
  }

  private async refresh(): Promise<void> {
    const all = await listSaves();
    this.records = new Map(all.map((r) => [r.slot, r]));
    this.render();
  }

  private render(): void {
    const fmt = new Intl.DateTimeFormat(getLang() === 'ko' ? 'ko-KR' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    this.cards = SLOT_IDS.map((slot, i) => {
      const rec = this.records.get(slot);
      const name = slot === 'auto' ? t('load.slot.auto') : `${t('load.slot')} ${slot.slice(-1)}`;
      const card = h('div', { class: `slot${rec ? '' : ' is-empty'}`, role: 'button', tabindex: '-1' }, [
        h('div', { class: 'slot-no', text: slot === 'auto' ? 'A' : slot.slice(-1).padStart(2, '0') }),
        h('div', { class: 'slot-main' }, [
          h('div', { class: 'slot-name', text: name }),
          rec
            ? h('div', { class: 'slot-chapter', text: t(`chapter.${rec.state.chapter}` as StringKey) ?? rec.state.chapter })
            : h('div', { class: 'slot-chapter slot-chapter--empty', text: t('load.empty') }),
        ]),
        rec
          ? h('div', { class: 'slot-meta' }, [
              h('div', { text: fmt.format(rec.updatedAt) }),
              h('div', { text: `${t('load.playtime')} ${formatPlayTime(rec.playTimeSec)}` }),
            ])
          : null,
        rec ? h('button', { class: 'slot-del', type: 'button', 'aria-label': 'delete', text: 'DEL' }) : null,
      ]);
      onHover(card, () => {
        if (i === this.index) return;
        audio.hover();
        this.setIndex(i, false, false);
      });
      card.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).classList.contains('slot-del')) void this.remove(i);
        else this.pick(i);
      });
      return card;
    });
    this.body.replaceChildren(...this.cards);
    if (this.records.size === 0) this.body.append(h('p', { class: 'panel-note', text: t('load.none') }));
    this.setIndex(Math.min(this.index, this.cards.length - 1), false);
  }

  private setIndex(i: number, sound: boolean, reveal = true): void {
    if (sound && i !== this.index) audio.move();
    this.index = i;
    this.cards.forEach((c, k) => c.classList.toggle('is-focused', k === i));
    if (reveal) this.reveal(this.cards[i]);
  }

  /** Scroll only this panel's list (no scrollIntoView: it would move the page). */
  private reveal(el: HTMLElement | undefined): void {
    if (!el) return;
    const box = this.body;
    const top = el.offsetTop - box.offsetTop;
    const bottom = top + el.offsetHeight;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
  }

  private pick(i: number): void {
    const rec = this.records.get(SLOT_IDS[i]);
    if (!rec) {
      audio.denied();
      return;
    }
    audio.select();
    this.onLoad(rec);
  }

  private async remove(i: number): Promise<void> {
    const slot = SLOT_IDS[i];
    if (!this.records.has(slot) || this.busy) {
      audio.denied();
      return;
    }
    this.busy = true;
    const ok = await confirmDialog(this.parent, 'confirm.delete.title', 'confirm.delete.body');
    if (ok) {
      await deleteSave(slot);
      await this.refresh();
      this.onChanged();
    }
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
        this.pick(this.index);
        return true;
      case 'Delete':
      case 'KeyX':
        void this.remove(this.index);
        return true;
      case 'Escape':
      case 'Backspace':
        this.close();
        return true;
    }
    return false;
  }
}

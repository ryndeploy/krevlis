import { h } from '../core/stage';
import { t } from '../i18n';
import { audio } from '../systems/audio';
import type { CaseRecordState } from '../systems/save';
import { Panel } from '../ui/panel';
import { tr, type Tx } from './text';
import type { EvidenceDef } from './types';

/**
 * The case record (CHAPTER 02 ACT 01, design "사건 기록 화면"): eight fields, the evidence gathered, the
 * classification and the follow-up checks. Built on the case file's panel (no new frame): the same dark file.
 *
 * - Place: drag a piece onto a field, or pick it with ↑↓ and press 1-8. BACKSPACE takes it out of the last field it
 *   went into. A piece may sit in more than one field.
 * - Nothing is marked right or wrong, and nothing blocks filing but an unplaced piece or no classification.
 * - Review → "it cannot be changed" → file. ESC while writing closes and keeps the draft (in the game state; it
 *   reaches a save file only when the player saves).
 */
export interface RecordField {
  id: string;
  label: Tx;
}
export interface RecordKind {
  id: string;
  label: Tx;
}
export interface RecordCheck {
  id: string;
  /** The evidence that brings the question up; none: always shown. */
  needs?: string;
  text: Tx;
}

export interface CaseRecordOptions {
  state: CaseRecordState;
  /** The evidence that goes in: what was gathered, required first. */
  evidence: EvidenceDef[];
  fields: RecordField[];
  kinds: RecordKind[];
  checks: RecordCheck[];
  /** Called once, when the player files it. */
  onSubmit: () => void;
}

type Stage = 'edit' | 'review' | 'confirm';

export class CaseRecord extends Panel {
  private stageOf: Stage = 'edit';
  private index = 0;
  private content: HTMLElement;

  constructor(
    parent: HTMLElement,
    private o: CaseRecordOptions,
  ) {
    super(parent, 'crec.title', 'crec.sub', 'CASE 0214-K', ['crec.hint.nav', 'crec.hint.place', 'crec.hint.remove', 'crec.hint.drag', 'crec.hint.kind', 'hint.close']);
    this.root.classList.add('panel--wide', 'panel--case', 'panel--record');
    this.content = h('div', { class: 'rec' });
    this.body.append(this.content);
    this.render();
  }

  private get r(): CaseRecordState {
    return this.o.state;
  }

  /** The checks the gathered evidence raises (only those). */
  private checksShown(): RecordCheck[] {
    const have = new Set(this.o.evidence.map((e) => e.id));
    return this.o.checks.filter((c) => !c.needs || have.has(c.needs));
  }

  private placedIn(id: string): number[] {
    return this.o.fields.map((f, i) => ((this.r.fields[f.id] ?? []).includes(id) ? i : -1)).filter((i) => i >= 0);
  }

  private ready(): boolean {
    return !!this.r.kind && this.o.evidence.every((e) => this.placedIn(e.id).length > 0);
  }

  private touch(): void {
    if (this.r.status === 'none') this.r.status = 'draft';
  }

  // ---------------------------------------------------------------- changes

  private place(evId: string, field: number): void {
    const f = this.o.fields[field];
    if (!f) return;
    const list = (this.r.fields[f.id] ??= []);
    if (list.includes(evId)) return;
    list.push(evId);
    this.touch();
    audio.select();
    this.render();
  }

  /** Out of the field it went into last (the order of each field's list keeps no time, so: the last field holding it). */
  private remove(evId: string, field?: number): void {
    const where = this.placedIn(evId);
    const i = field ?? where[where.length - 1];
    if (i === undefined || !where.includes(i)) return;
    const f = this.o.fields[i];
    this.r.fields[f.id] = (this.r.fields[f.id] ?? []).filter((x) => x !== evId);
    audio.back();
    this.render();
  }

  private setKind(id: string): void {
    if (this.r.kind === id) return;
    this.r.kind = id;
    this.touch();
    audio.select();
    this.render();
  }

  private toggleCheck(id: string): void {
    const c = this.r.checks;
    this.r.checks = c.includes(id) ? c.filter((x) => x !== id) : [...c, id];
    this.touch();
    audio.select();
    this.render();
  }

  // ---------------------------------------------------------------- drawing

  private render(): void {
    if (this.stageOf === 'edit') this.renderEdit();
    else this.renderReview();
  }

  private renderEdit(): void {
    const evs = this.o.evidence;
    this.index = Math.min(this.index, Math.max(0, evs.length - 1));
    const list = h(
      'div',
      { class: 'case-list rec-list' },
      evs.map((e, i) => {
        const at = this.placedIn(e.id);
        const el = h('div', { class: `case-item rec-ev${i === this.index ? ' is-focused' : ''}${at.length ? ' is-placed' : ''}`, role: 'button', draggable: 'true' }, [
          h('span', { class: 'case-no', text: e.no }),
          h('span', { class: 'case-name', text: tr(e.name) }),
          h('span', { class: 'rec-at', text: at.length ? at.map((k) => k + 1).join(' · ') : '' }),
        ]);
        el.addEventListener('click', () => {
          if (i !== this.index) audio.move();
          this.index = i;
          this.render();
        });
        el.addEventListener('dragstart', (ev) => {
          ev.dataTransfer?.setData('text/plain', e.id);
          this.index = i;
        });
        return el;
      }),
    );
    const grid = h(
      'div',
      { class: 'rec-grid' },
      this.o.fields.map((f, i) => this.fieldBox(f, i, true)),
    );
    const btn = h('button', { class: 'sgn-btn sgn-btn--main rec-go', type: 'button', text: t('crec.review') }) as HTMLButtonElement;
    btn.disabled = !this.ready();
    btn.addEventListener('click', () => this.toReview());
    this.content.replaceChildren(
      h('div', { class: 'rec-split' }, [h('div', { class: 'rec-col' }, [h('div', { class: 'case-group' }, [h('span', { text: t('crec.evidence') })]), list]), grid]),
      h('div', { class: 'rec-foot' }, [h('span', { class: 'rec-need', text: this.ready() ? '' : t('crec.need') }), btn]),
    );
    const cur = list.children[this.index] as HTMLElement | undefined;
    if (cur) requestAnimationFrame(() => cur.scrollIntoView({ block: 'nearest' }));
  }

  /** One field: its number and name, what is in it; field 1 holds the classification, field 8 the checks. */
  private fieldBox(f: RecordField, i: number, edit: boolean): HTMLElement {
    const byId = new Map(this.o.evidence.map((e) => [e.id, e]));
    const ids = this.r.fields[f.id] ?? [];
    const chips = ids
      .map((id) => byId.get(id))
      .filter((e): e is EvidenceDef => !!e)
      .map((e) => {
        const c = h('span', { class: 'rec-chip', title: tr(e.name) }, [h('b', { text: e.no }), h('span', { text: tr(e.name) })]);
        if (edit) c.addEventListener('click', () => this.remove(e.id, i));
        return c;
      });
    const extra: HTMLElement[] = [];
    if (i === 0) {
      extra.push(
        h(
          'div',
          { class: 'rec-kinds' },
          this.o.kinds.map((k) => {
            const b = h('button', { class: `rec-kind${this.r.kind === k.id ? ' is-on' : ''}`, type: 'button', text: tr(k.label) });
            if (edit) b.addEventListener('click', () => this.setKind(k.id));
            else b.disabled = true;
            return b;
          }),
        ),
      );
    }
    if (f.id === 'followup') {
      const qs = this.checksShown();
      extra.push(
        h(
          'div',
          { class: 'rec-checks' },
          qs.map((q) => {
            const on = this.r.checks.includes(q.id);
            const b = h('button', { class: `rec-check${on ? ' is-on' : ''}`, type: 'button' }, [h('span', { class: 'rec-box', text: on ? '✓' : '' }), h('span', { text: tr(q.text) })]);
            if (edit) b.addEventListener('click', () => this.toggleCheck(q.id));
            else b.disabled = true;
            return b;
          }),
        ),
      );
    }
    const box = h('div', { class: 'rec-field' }, [
      h('div', { class: 'rec-head' }, [h('span', { class: 'rec-num', text: String(i + 1) }), h('span', { text: tr(f.label) })]),
      ...extra,
      h('div', { class: 'rec-chips' }, chips.length ? chips : [h('span', { class: 'rec-none', text: t('crec.empty') })]),
    ]);
    if (edit) {
      box.addEventListener('dragover', (ev) => {
        ev.preventDefault();
        box.classList.add('is-over');
      });
      box.addEventListener('dragleave', () => box.classList.remove('is-over'));
      box.addEventListener('drop', (ev) => {
        ev.preventDefault();
        box.classList.remove('is-over');
        const id = ev.dataTransfer?.getData('text/plain');
        if (id) this.place(id, i);
      });
    }
    return box;
  }

  private renderReview(): void {
    const sheet = h('div', { class: 'rec-grid rec-grid--review' }, this.o.fields.map((f, i) => this.fieldBox(f, i, false)));
    const confirm = this.stageOf === 'confirm';
    const back = h('button', { class: 'sgn-btn', type: 'button', text: t(confirm ? 'crec.cancel' : 'crec.back') });
    back.addEventListener('click', () => this.stepBack());
    const go = h('button', { class: 'sgn-btn sgn-btn--main', type: 'button', text: t('crec.submit') });
    go.addEventListener('click', () => this.forward());
    this.content.replaceChildren(
      sheet,
      h('div', { class: 'rec-foot' }, [h('span', { class: `rec-need${confirm ? ' rec-warn' : ''}`, text: confirm ? t('crec.confirm') : '' }), back, go]),
    );
  }

  // ---------------------------------------------------------------- flow

  private toReview(): void {
    if (!this.ready()) {
      audio.locked();
      return;
    }
    audio.select();
    this.stageOf = 'review';
    this.render();
  }

  private forward(): void {
    if (this.stageOf === 'review') {
      audio.select();
      this.stageOf = 'confirm';
      this.render();
    } else if (this.stageOf === 'confirm') {
      audio.select();
      this.o.onSubmit();
      this.close(false);
    }
  }

  private stepBack(): void {
    audio.back();
    this.stageOf = this.stageOf === 'confirm' ? 'review' : 'edit';
    this.render();
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.repeat) return true;
    if (this.stageOf !== 'edit') {
      if (e.code === 'Escape' || e.code === 'Backspace') this.stepBack();
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') this.forward();
      return true;
    }
    const evs = this.o.evidence;
    const n = evs.length;
    const cur = evs[this.index];
    const digit = /^(Digit|Numpad)([1-8])$/.exec(e.code);
    if (digit && cur) {
      this.place(cur.id, Number(digit[2]) - 1);
      return true;
    }
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        if (n) {
          audio.move();
          this.index = (this.index - 1 + n) % n;
          this.render();
        }
        return true;
      case 'ArrowDown':
      case 'KeyS':
        if (n) {
          audio.move();
          this.index = (this.index + 1) % n;
          this.render();
        }
        return true;
      case 'Backspace':
      case 'Delete':
        if (cur) this.remove(cur.id);
        return true;
      case 'KeyK': {
        const ks = this.o.kinds;
        const at = ks.findIndex((k) => k.id === this.r.kind);
        this.setKind(ks[(at + 1) % ks.length].id);
        return true;
      }
      case 'Enter':
      case 'NumpadEnter':
        this.toReview();
        return true;
      case 'Escape':
        this.close();
        return true;
    }
    return true;
  }
}

/** The filed record, read only (the case file's '사건 기록' tab after filing). */
export function recordSheet(state: CaseRecordState, evidence: EvidenceDef[], fields: RecordField[], kinds: RecordKind[], checks: RecordCheck[]): HTMLElement {
  const byId = new Map(evidence.map((e) => [e.id, e]));
  const kind = kinds.find((k) => k.id === state.kind);
  return h('div', { class: 'rec rec--sheet' }, [
    h('div', { class: 'rec-filed', text: `${t('crec.filed')} ${state.submittedAt}` }),
    h(
      'div',
      { class: 'rec-grid rec-grid--review' },
      fields.map((f, i) => {
        const ids = state.fields[f.id] ?? [];
        const extra: HTMLElement[] = [];
        if (i === 0) extra.push(h('div', { class: 'rec-kinds' }, [h('span', { class: 'rec-kind is-on', text: kind ? tr(kind.label) : t('crec.empty') })]));
        if (f.id === 'followup')
          extra.push(h('div', { class: 'rec-checks' }, checks.filter((c) => state.checks.includes(c.id)).map((c) => h('span', { class: 'rec-check is-on' }, [h('span', { class: 'rec-box', text: '✓' }), h('span', { text: tr(c.text) })]))));
        const chips = ids.map((id) => byId.get(id)).filter((e): e is EvidenceDef => !!e).map((e) => h('span', { class: 'rec-chip' }, [h('b', { text: e.no }), h('span', { text: tr(e.name) })]));
        return h('div', { class: 'rec-field' }, [
          h('div', { class: 'rec-head' }, [h('span', { class: 'rec-num', text: String(i + 1) }), h('span', { text: tr(f.label) })]),
          ...extra,
          h('div', { class: 'rec-chips' }, chips.length ? chips : [h('span', { class: 'rec-none', text: t('crec.empty') })]),
        ]);
      }),
    ),
  ]);
}

import aaronIdUrl from '../../assets/characters/aaron_id.jpg';
import { h } from '../../core/stage';
import { audio } from '../../systems/audio';
import type { CaseRecordState } from '../../systems/save';
import { tr, type Tx } from '../../game/text';
import { Panel } from '../../ui/panel';
import { CASE_KINDS, RECORD_FIELDS, type FollowUp } from './data';

export interface RecordEvidence {
  id: string;
  no: string;
  name: Tx;
}

export interface RecordSource {
  /** Every piece of evidence in the case file, in case-file order (the filed record itself left out). */
  evidence: RecordEvidence[];
  /** Follow-up questions the player can tick: only those whose evidence (or log entry) is in hand. */
  followUps: FollowUp[];
  /** The draft (kept in the save while the form is shut); filled in place. */
  record: CaseRecordState;
  /** Called on every change, so the draft is saved with the game. */
  changed(): void;
  /** Filing: after the confirm step. The form closes itself. */
  submit(): void;
}

const TX = {
  officer: { ko: '담당 형사', en: 'Investigating officer' },
  officerName: { ko: '에런 밀러 · 강력계', en: 'Aaron Miller · Homicide' },
  kind: { ko: '사건 분류', en: 'Case type' },
  evidence: { ko: '증거', en: 'Evidence' },
  fields: { ko: '기록 항목', en: 'Record' },
  follow: { ko: '추가 확인 필요', en: 'Needs follow-up' },
  empty: { ko: '— 비어 있음 —', en: '— empty —' },
  review: { ko: '제출 검토', en: 'Review and file' },
  need: { ko: '분류를 고르고 모든 증거를 항목에 넣어야 제출할 수 있다', en: 'Pick a case type and put every piece of evidence in the record to file' },
  left: { ko: '남은 증거', en: 'Not placed' },
  warn: { ko: '제출하면 고칠 수 없습니다.', en: 'Once filed, this cannot be changed.' },
  confirm: { ko: 'ENTER 제출', en: 'ENTER File it' },
  back: { ko: 'ESC 돌아가기', en: 'ESC Go back' },
  none: { ko: '없음', en: 'None' },
  placeHint: { ko: '1–6 항목에 넣기 · BACKSPACE 빼기', en: '1–6 put in a box · BACKSPACE take out' },
} satisfies Record<string, Tx>;

type Row = { kind: 'kind'; id: string } | { kind: 'ev'; id: string } | { kind: 'follow'; id: string } | { kind: 'submit' };

/**
 * The first case record (CHAPTER 02, ACT 01, at Aaron's desk). The player picks the case type, sorts every piece of
 * evidence into one of six boxes and ticks what still needs checking. The form never says a placement is right or
 * wrong and never blocks filing over one (see data.ts FITS); it only asks that nothing is left out. Filing is final.
 *
 * Keys: ↑↓ move · ENTER / SPACE pick (type, tick, review) · 1–6 put the marked evidence in a box · BACKSPACE take it
 * out · ESC close (the draft stays). Mouse: click a piece of evidence, then a box; click the rest.
 */
export class RecordForm extends Panel {
  private rows: Row[] = [];
  private index = 0;
  private list: HTMLElement;
  private boxes: HTMLElement;
  private reviewEl: HTMLElement | null = null;

  constructor(
    parent: HTMLElement,
    private src: RecordSource,
  ) {
    super(parent, 'rec.title', 'rec.sub', 'CASE 0214-K', ['rec.hint.nav', 'rec.hint.place', 'hint.close']);
    this.root.classList.add('panel--wide', 'panel--record');
    const r = src.record;
    if (r.status === 'none') r.status = 'draft';
    // a draft from an older save may hold evidence that is no longer listed: dropped quietly
    const have = new Set(src.evidence.map((e) => e.id));
    for (const k of Object.keys(r.fields)) r.fields[k] = r.fields[k].filter((id) => have.has(id));
    r.checks = r.checks.filter((id) => src.followUps.some((f) => f.id === id));
    this.list = h('div', { class: 'rec-list' });
    this.boxes = h('div', { class: 'rec-boxes' });
    // who files it: Aaron, his ID photo (2026-12-21)
    this.body.append(
      h('div', { class: 'rec-officer' }, [
        h('img', { class: 'rec-officer-photo', src: aaronIdUrl, alt: '' }),
        h('div', { class: 'rec-officer-text' }, [h('span', { text: tr(TX.officer) }), h('b', { text: tr(TX.officerName) })]),
      ]),
    );
    this.body.append(h('div', { class: 'rec-wrap' }, [this.list, this.boxes]));
    this.rows = [
      ...CASE_KINDS.map((k) => ({ kind: 'kind', id: k.id }) as Row),
      ...src.evidence.map((e) => ({ kind: 'ev', id: e.id }) as Row),
      ...src.followUps.map((f) => ({ kind: 'follow', id: f.id }) as Row),
      { kind: 'submit' },
    ];
    // start on the first piece of evidence not yet placed (or the type, when none is picked)
    const firstOpen = this.rows.findIndex((row) => row.kind === 'ev' && !this.fieldOf(row.id));
    this.index = !r.kind ? 0 : firstOpen >= 0 ? firstOpen : this.rows.length - 1;
    this.render();
  }

  private fieldOf(id: string): string | null {
    for (const [k, ids] of Object.entries(this.src.record.fields)) if (ids.includes(id)) return k;
    return null;
  }

  private unplaced(): RecordEvidence[] {
    return this.src.evidence.filter((e) => !this.fieldOf(e.id));
  }

  private ready(): boolean {
    return !!this.src.record.kind && this.unplaced().length === 0;
  }

  // ---------------------------------------------------------------- changes

  private place(evId: string, field: string): void {
    const f = this.src.record.fields;
    const was = this.fieldOf(evId);
    for (const k of Object.keys(f)) f[k] = f[k].filter((x) => x !== evId);
    if (was !== field) (f[field] ??= []).push(evId);
    audio.select();
    this.src.changed();
    // on to the next piece still open, so sorting runs down the list
    if (was !== field) {
      const next = this.rows.findIndex((row, i) => i > this.index && row.kind === 'ev' && !this.fieldOf(row.id));
      if (next >= 0) this.index = next;
    }
    this.render();
  }

  private takeOut(evId: string): void {
    const f = this.src.record.fields;
    if (!this.fieldOf(evId)) return;
    for (const k of Object.keys(f)) f[k] = f[k].filter((x) => x !== evId);
    audio.back();
    this.src.changed();
    this.render();
  }

  private activate(i: number): void {
    const row = this.rows[i];
    if (!row) return;
    this.index = i;
    const r = this.src.record;
    if (row.kind === 'kind') {
      r.kind = row.id;
      audio.select();
      this.src.changed();
    } else if (row.kind === 'follow') {
      r.checks = r.checks.includes(row.id) ? r.checks.filter((x) => x !== row.id) : [...r.checks, row.id];
      audio.select();
      this.src.changed();
    } else if (row.kind === 'submit') {
      if (this.ready()) this.openReview();
      else audio.locked();
      return;
    }
    this.render();
  }

  // ---------------------------------------------------------------- drawing

  private render(): void {
    const r = this.src.record;
    const rows: HTMLElement[] = [];
    let section = '';
    this.rows.forEach((row, i) => {
      if (row.kind !== section) {
        section = row.kind;
        const label = row.kind === 'kind' ? TX.kind : row.kind === 'ev' ? TX.evidence : row.kind === 'follow' ? TX.follow : null;
        if (label) rows.push(h('div', { class: 'rec-sec', text: tr(label) }));
      }
      let el: HTMLElement;
      if (row.kind === 'kind') {
        const k = CASE_KINDS.find((c) => c.id === row.id)!;
        el = h('button', { class: `rec-row rec-kind${r.kind === row.id ? ' is-set' : ''}`, type: 'button' }, [h('span', { class: 'rec-mark', text: r.kind === row.id ? '●' : '○' }), h('span', { text: tr(k.name) })]);
      } else if (row.kind === 'ev') {
        const ev = this.src.evidence.find((e) => e.id === row.id)!;
        const fld = this.fieldOf(row.id);
        const fi = fld ? RECORD_FIELDS.findIndex((f) => f.id === fld) : -1;
        el = h('button', { class: `rec-row rec-ev${fld ? ' is-set' : ''}`, type: 'button' }, [
          h('span', { class: 'rec-no', text: ev.no }),
          h('span', { class: 'rec-name', text: tr(ev.name) }),
          h('span', { class: 'rec-where', text: fi >= 0 ? String(fi + 1) : '·' }),
        ]);
      } else if (row.kind === 'follow') {
        const fu = this.src.followUps.find((f) => f.id === row.id)!;
        const on = r.checks.includes(row.id);
        el = h('button', { class: `rec-row rec-follow${on ? ' is-set' : ''}`, type: 'button' }, [h('span', { class: 'rec-mark', text: on ? '☑' : '☐' }), h('span', { text: tr(fu.text) })]);
      } else {
        el = h('button', { class: `rec-row rec-submit${this.ready() ? '' : ' is-off'}`, type: 'button' }, [h('span', { text: tr(TX.review) })]);
      }
      if (i === this.index) el.classList.add('is-on');
      el.addEventListener('click', () => this.activate(i));
      el.addEventListener('mouseenter', () => {
        if (this.index === i) return;
        this.index = i;
        this.list.querySelectorAll('.rec-row').forEach((x, j) => x.classList.toggle('is-on', j === i));
      });
      rows.push(el);
    });
    const left = this.unplaced().length;
    rows.push(h('div', { class: 'rec-note', text: this.ready() ? '' : `${tr(TX.need)} · ${tr(TX.left)} ${left}` }));
    this.list.replaceChildren(...rows);
    this.list.querySelector('.rec-row.is-on')?.scrollIntoView({ block: 'nearest' });

    const cur = this.rows[this.index];
    this.boxes.replaceChildren(
      h('div', { class: 'rec-sec', text: `${tr(TX.fields)} — ${tr(TX.placeHint)}` }),
      ...RECORD_FIELDS.map((f, i) => {
        const ids = r.fields[f.id] ?? [];
        const box = h('div', { class: `rec-box${cur?.kind === 'ev' ? ' is-target' : ''}` }, [
          h('div', { class: 'rec-box-head' }, [h('span', { class: 'rec-key', text: String(i + 1) }), h('b', { text: tr(f.name) }), h('i', { text: tr(f.hint) })]),
          h(
            'div',
            { class: 'rec-box-items' },
            ids.length
              ? ids.map((id) => {
                  const ev = this.src.evidence.find((e) => e.id === id);
                  const chip = h('span', { class: 'rec-chip', text: ev ? `${ev.no} ${tr(ev.name)}` : id });
                  chip.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.takeOut(id);
                  });
                  return chip;
                })
              : [h('span', { class: 'rec-empty', text: tr(TX.empty) })],
          ),
        ]);
        box.addEventListener('click', () => {
          const row = this.rows[this.index];
          if (row?.kind === 'ev') this.place(row.id, f.id);
        });
        return box;
      }),
    );
  }

  // ---------------------------------------------------------------- review and filing

  private openReview(): void {
    const r = this.src.record;
    audio.inspectOpen();
    const kind = CASE_KINDS.find((k) => k.id === r.kind);
    const fields = RECORD_FIELDS.map((f) =>
      h('div', { class: 'rec-rv-row' }, [
        h('b', { text: tr(f.name) }),
        h('span', {
          text: (r.fields[f.id] ?? []).map((id) => this.src.evidence.find((e) => e.id === id)?.no ?? id).join(', ') || tr(TX.none),
        }),
      ]),
    );
    const checks = r.checks.map((id) => this.src.followUps.find((f) => f.id === id)).filter(Boolean) as FollowUp[];
    this.reviewEl = h('div', { class: 'rec-review' }, [
      h('div', { class: 'rec-rv-card' }, [
        h('div', { class: 'rec-sec', text: tr(TX.review) }),
        h('div', { class: 'rec-rv-row' }, [h('b', { text: tr(TX.kind) }), h('span', { text: kind ? tr(kind.name) : '' })]),
        ...fields,
        h('div', { class: 'rec-rv-row' }, [h('b', { text: tr(TX.follow) }), h('span', { text: checks.length ? checks.map((c) => tr(c.text)).join(' · ') : tr(TX.none) })]),
        h('div', { class: 'rec-warn', text: tr(TX.warn) }),
        h('div', { class: 'rec-rv-btns' }, [
          (() => {
            const b = h('button', { class: 'rec-rv-btn', type: 'button', text: tr(TX.back) });
            b.addEventListener('click', () => this.closeReview());
            return b;
          })(),
          (() => {
            const b = h('button', { class: 'rec-rv-btn is-main', type: 'button', text: tr(TX.confirm) });
            b.addEventListener('click', () => this.file());
            return b;
          })(),
        ]),
      ]),
    ]);
    this.root.append(this.reviewEl);
  }

  private closeReview(): void {
    this.reviewEl?.remove();
    this.reviewEl = null;
    audio.back();
  }

  private file(): void {
    if (!this.ready()) return;
    this.reviewEl?.remove();
    this.reviewEl = null;
    this.close(false);
    this.src.submit();
  }

  onKey(e: KeyboardEvent): boolean {
    if (this.reviewEl) {
      if (e.code === 'Escape') this.closeReview();
      else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) this.file();
      return true;
    }
    if (e.code === 'Escape') {
      this.close();
      return true;
    }
    const row = this.rows[this.index];
    const n = Number(e.key);
    if (n >= 1 && n <= RECORD_FIELDS.length && !e.repeat) {
      if (row?.kind === 'ev') this.place(row.id, RECORD_FIELDS[n - 1].id);
      else audio.locked();
      return true;
    }
    if (e.code === 'Backspace' || e.code === 'Delete') {
      if (row?.kind === 'ev') this.takeOut(row.id);
      return true;
    }
    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      this.index = (this.index + this.rows.length - 1) % this.rows.length;
      audio.hover();
      this.render();
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      this.index = (this.index + 1) % this.rows.length;
      audio.hover();
      this.render();
    } else if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') && !e.repeat) this.activate(this.index);
    return true;
  }
}

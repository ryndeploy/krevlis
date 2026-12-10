import { h, onHover } from '../../core/stage';
import { t } from '../../i18n';
import { audio } from '../../systems/audio';
import { buildExportFile, exportFileName, importSaves, listSaves, parseExportFile } from '../../systems/save';
import { confirmDialog, toast } from '../../ui/dialog';
import { Panel } from '../../ui/panel';

interface ClaudeDownloads {
  save(req: { filename: string; data: string | Blob }): Promise<{ status: string }>;
}
type ClaudeWindow = Window & { claude?: { use(name: string): Promise<unknown> } };

/** Inside a claude.ai artifact, files go through the platform's downloads capability. */
const claudeDownloads: Promise<ClaudeDownloads | null> | null = (window as ClaudeWindow).claude?.use
  ? (window as ClaudeWindow).claude!.use('downloads').then((d) => (d as ClaudeDownloads) ?? null).catch(() => null)
  : null;

type SavePickerWindow = Window & {
  showSaveFilePicker?: (opts: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<{ createWritable(): Promise<{ write(d: Blob): Promise<void>; close(): Promise<void> }> }>;
};

/**
 * Export / import of save data as a single JSON file.
 * Uses the File System Access API (Chromium) so the player can choose the
 * destination; elsewhere falls back to a regular download.
 */
export class ExportPanel extends Panel {
  private actions: HTMLButtonElement[] = [];
  private index = 0;
  private countEl: HTMLElement;
  private fileInput: HTMLInputElement;
  private canPick = !claudeDownloads && typeof (window as SavePickerWindow).showSaveFilePicker === 'function';

  constructor(
    parent: HTMLElement,
    private onChanged: () => void,
  ) {
    super(parent, 'export.title', 'export.subtitle', 'TRANSFER — 3F', ['hint.nav', 'hint.select', 'hint.back']);
    this.countEl = h('dd', { text: '—' });
    this.fileInput = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden' }) as HTMLInputElement;
    this.fileInput.addEventListener('change', () => void this.handleFile());

    const exportBtn = h('button', { class: 'action', type: 'button', i18n: 'export.all' });
    const importBtn = h('button', { class: 'action', type: 'button', i18n: 'export.import' });
    exportBtn.addEventListener('click', () => void this.doExport());
    importBtn.addEventListener('click', () => this.fileInput.click());
    this.actions = [exportBtn, importBtn];
    this.actions.forEach((b, i) => onHover(b, () => this.hoverTo(i)));

    this.body.append(
      h('dl', { class: 'facts' }, [
        h('dt', { i18n: 'export.format' }),
        h('dd', { i18n: 'export.formatValue' }),
        h('dt', { i18n: 'export.path' }),
        h('dd', { i18n: claudeDownloads ? 'export.pathClaude' : this.canPick ? 'export.pathPicker' : 'export.pathDownload' }),
        h('dt', { i18n: 'export.count' }),
        this.countEl,
      ]),
      h('div', { class: 'actions' }, this.actions),
      this.fileInput,
    );
    this.setIndex(0, false);
    void this.refreshCount();
  }

  private async refreshCount(): Promise<number> {
    const n = (await listSaves()).length;
    this.countEl.textContent = String(n);
    this.actions[0].toggleAttribute('aria-disabled', n === 0);
    return n;
  }

  private hoverTo(i: number): void {
    if (i === this.index) return;
    audio.hover();
    this.setIndex(i, false);
  }

  private setIndex(i: number, sound: boolean): void {
    if (sound && i !== this.index) audio.move();
    this.index = i;
    this.actions.forEach((b, k) => b.classList.toggle('is-focused', k === i));
  }

  private async doExport(): Promise<void> {
    const file = await buildExportFile();
    if (file.saves.length === 0) {
      audio.denied();
      toast(this.root, t('export.nothing'));
      return;
    }
    audio.select();
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const name = exportFileName();
    if (claudeDownloads) {
      const dl = await claudeDownloads;
      if (!dl) {
        audio.denied();
        toast(this.root, t('export.unavailable'));
        return;
      }
      try {
        await dl.save({ filename: name, data: blob });
        toast(this.root, t('export.done'));
      } catch (err) {
        const code = (err as { code?: string })?.code;
        toast(this.root, t(code === 'declined' ? 'export.cancelled' : 'export.unavailable'));
      }
      return;
    }
    const w = window as SavePickerWindow;
    if (w.showSaveFilePicker) {
      try {
        const handle = await w.showSaveFilePicker({
          suggestedName: name,
          types: [{ description: 'KREVLIS save', accept: { 'application/json': ['.json'] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        toast(this.root, t('export.done'));
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') toast(this.root, t('export.cancelled'));
        else this.download(blob, name);
      }
      return;
    }
    this.download(blob, name);
  }

  private download(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(this.root, t('export.done'));
  }

  private async handleFile(): Promise<void> {
    const f = this.fileInput.files?.[0];
    this.fileInput.value = '';
    if (!f) return;
    const parsed = parseExportFile(await f.text());
    if (!parsed) {
      audio.denied();
      toast(this.root, t('export.invalid'));
      return;
    }
    const ok = await confirmDialog(this.parent, 'confirm.import.title', 'confirm.import.body');
    if (!ok) return;
    const n = await importSaves(parsed);
    await this.refreshCount();
    this.onChanged();
    toast(this.root, `${n}${t('export.imported')}`);
  }

  onKey(e: KeyboardEvent): boolean {
    switch (e.code) {
      case 'ArrowUp':
      case 'ArrowDown':
      case 'KeyW':
      case 'KeyS':
        this.setIndex(this.index === 0 ? 1 : 0, true);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        if (this.index === 0) void this.doExport();
        else {
          audio.select();
          this.fileInput.click();
        }
        return true;
      case 'Escape':
      case 'Backspace':
        this.close();
        return true;
    }
    return false;
  }
}

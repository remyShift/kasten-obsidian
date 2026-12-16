import { FileSystemAdapter, getLanguage, ItemView, Plugin, TFile, type Vault, type WorkspaceLeaf } from 'obsidian';
import { isLanguage } from '@/shared/i18n/language';
import { creationTimeMs } from '@/vault-index/vault-files';
import { LiveIndex } from './live-index/live-index';
import type { VaultEvent, VaultFile } from './live-index/vault-notes';
import { paneMessagesFor, type PaneMessages } from './pane/messages';
import { mountPane, type MountedPane } from './pane/mount-pane';
import paneCss from './pane/pane.css';
import { readVaultSettings } from './settings/vault-settings';

const VIEW_TYPE = 'kasten-desk';
const ICON = 'archive';

/** The only module that touches the Obsidian API (docs/adr/0001): it stays thin, since only `pnpm e2e` runs it. */
export default class KastenPlugin extends Plugin {
  override onload() {
    const { vault, workspace } = this.app;
    const language = getLanguage();
    const messages = paneMessagesFor(isLanguage(language) ? language : 'en');
    const liveIndex = new LiveIndex({
      vault: { list: () => vault.getMarkdownFiles().map((file) => vaultFile(vault, file)) },
      readSettings: () => readVaultSettings(folderOf(vault)),
    });
    this.register(() => liveIndex.close());

    this.registerView(VIEW_TYPE, (leaf) => new KastenView(leaf, { liveIndex, messages }));
    this.addRibbonIcon(ICON, messages.openPane, () => void this.openPane());
    this.addCommand({ id: 'open-desk', name: messages.openPane, callback: () => void this.openPane() });
    this.addCommand({
      id: 'rebuild-index',
      name: messages.rebuildIndex,
      callback: () => void liveIndex.rebuild(),
    });
    // Before the layout is ready, Obsidian sends a `create` for every file it loads.
    workspace.onLayoutReady(() => {
      this.follow((event) => liveIndex.record(event));
      void liveIndex.rebuild();
    });
  }

  private follow(record: (event: VaultEvent) => void) {
    const { vault } = this.app;
    const written = (file: unknown) => {
      if (file instanceof TFile) record({ kind: 'written', file: vaultFile(vault, file) });
    };
    this.registerEvent(vault.on('create', written));
    this.registerEvent(vault.on('modify', written));
    // A renamed or deleted folder sends an event for itself, left out here, and one for each file it holds.
    this.registerEvent(
      vault.on('rename', (file, from) => {
        if (file instanceof TFile)
          record({ kind: 'renamed', from: from.normalize('NFC'), file: vaultFile(vault, file) });
      }),
    );
    this.registerEvent(
      vault.on('delete', (file) => {
        if (file instanceof TFile) record({ kind: 'deleted', path: file.path.normalize('NFC') });
      }),
    );
  }

  private async openPane() {
    const { workspace } = this.app;
    const leaf = workspace.getLeavesOfType(VIEW_TYPE)[0] ?? workspace.getLeaf('tab');
    await leaf.setViewState({ type: VIEW_TYPE, active: true });
    await workspace.revealLeaf(leaf);
  }
}

class KastenView extends ItemView {
  private pane: MountedPane | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly content: { liveIndex: LiveIndex; messages: PaneMessages },
  ) {
    super(leaf);
  }

  override getViewType() {
    return VIEW_TYPE;
  }

  override getDisplayText() {
    return this.content.messages.name;
  }

  override getIcon() {
    return ICON;
  }

  override onOpen() {
    this.contentEl.addClass('kasten-view');
    const host = this.contentEl.createDiv({ cls: 'kasten-host' });
    const pane = mountPane(host, { css: paneCss, ...this.content });
    const followTheme = () => pane.setTheme(host.ownerDocument.body.hasClass('theme-dark') ? 'dark' : 'light');
    followTheme();
    this.registerEvent(this.app.workspace.on('css-change', followTheme));
    this.pane = pane;
    return Promise.resolve();
  }

  override onClose() {
    this.pane?.unmount();
    return Promise.resolve();
  }
}

function vaultFile(vault: Vault, file: TFile): VaultFile {
  const path = file.path.normalize('NFC');
  return {
    path,
    read: async () => {
      if (vault.getFileByPath(file.path) !== file) return null;
      return {
        relativePath: path,
        raw: await vault.cachedRead(file),
        mtimeMs: file.stat.mtime,
        birthtimeMs: creationTimeMs({ birthtimeMs: file.stat.ctime, mtimeMs: file.stat.mtime }),
      };
    },
  };
}

function folderOf({ adapter }: Vault): string {
  if (!(adapter instanceof FileSystemAdapter)) throw new Error('Kasten needs a vault on disk');
  return adapter.getBasePath();
}

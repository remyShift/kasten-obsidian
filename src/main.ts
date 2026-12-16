import {
  debounce,
  FileSystemAdapter,
  FuzzySuggestModal,
  getLanguage,
  ItemView,
  Keymap,
  moment,
  Notice,
  Plugin,
  PluginSettingTab,
  TFile,
  type App,
  type Vault,
  type WorkspaceLeaf,
} from 'obsidian';
import { isLanguage, type Language } from '@/shared/i18n/language';
import { creationTimeMs } from '@/vault-index/vault-files';
import { todaysDaily, UnusableDailyError, type DailyVault } from './daily/todays-daily';
import { LiveIndex } from './live-index/live-index';
import type { VaultEvent, VaultFile } from './live-index/vault-notes';
import { creationsReader } from './pane/creations';
import { paneMessagesFor } from './pane/messages';
import { mountPane, type MountedPane } from './pane/mount-pane';
import paneCss from './pane/pane.css';
import type { PaneProps } from './pane/Pane';
import { teachDatesOf } from './settings/date-locale';
import { settingsMessagesFor } from './settings/messages';
import { settingsPage } from './settings/settings-page';
import { SettingsStore } from './settings/settings-store';
import { readVaultSettings } from './settings/vault-settings';

const VIEW_TYPE = 'kasten-desk';
const ICON = 'archive';
/** A name being typed changes the settings at each key: the vault is read again once it stops. */
const TYPING_PAUSE_MS = 500;

/** The only module that touches the Obsidian API (docs/adr/0001): it stays thin, since only `pnpm e2e` runs it. */
export default class KastenPlugin extends Plugin {
  private readonly language: Language = languageOfObsidian();
  private readonly messages = paneMessagesFor(this.language);
  private readonly liveIndex = new LiveIndex({
    vault: { list: () => this.app.vault.getMarkdownFiles().map((file) => vaultFile(this.app.vault, file)) },
    readSettings: () => this.readSettings(),
  });
  private readonly store = new SettingsStore({
    messages: settingsMessagesFor(this.language),
    save: (saved) => this.saveData(saved).catch(() => void new Notice(this.messages.settingsNotSaved)),
    apply: debounce(() => void this.liveIndex.rebuild(), TYPING_PAUSE_MS, true),
  });
  /** Not `settingTab`: Obsidian keeps its own under that name, and empties it when the plugin is turned off. */
  private readonly settingsOnScreen = new KastenSettingTab(this, this.store, this.language);

  override async onload() {
    const { liveIndex, messages, language, store } = this;
    teachDatesOf(moment.locale(), moment.localeData());
    this.register(() => liveIndex.close());
    store.load(await this.loadData());

    const pane: PaneProps = {
      liveIndex,
      language,
      openNote: (path, event) => void this.openNote(path, event),
      openTodaysDaily: (event) => this.openTodaysDaily(event),
      readCreations: creationsReader(),
    };
    const comeBack = () => void liveIndex.followSettings();
    this.registerView(VIEW_TYPE, (leaf) => new KastenView(leaf, { pane, name: messages.name, comeBack }));
    this.addRibbonIcon(ICON, messages.openPane, () => void this.openPane());
    this.addCommand({ id: 'open-desk', name: messages.openPane, callback: () => void this.openPane() });
    this.addCommand({
      id: 'rebuild-index',
      name: messages.rebuildIndex,
      callback: () => void liveIndex.rebuild(),
    });
    this.addSettingTab(this.settingsOnScreen);
    // Before the layout is ready, Obsidian sends a `create` for every file it loads.
    this.app.workspace.onLayoutReady(() => {
      this.follow((event) => liveIndex.record(event));
      void liveIndex.rebuild();
    });
  }

  /**
   * The settings file was written from outside, by a sync for example. The rows on screen stand for the settings before:
   * they are drawn again at once, without waiting for the vault to be read.
   */
  override async onExternalSettingsChange() {
    this.store.load(await this.loadData());
    this.settingsOnScreen.update();
    void this.liveIndex.rebuild();
  }

  private readSettings() {
    const { vault } = this.app;
    return readVaultSettings(folderOf(vault), {
      configDir: vault.configDir,
      locale: moment.locale(),
      own: this.store.settings,
    });
  }

  private async openNote(path: string, event: MouseEvent) {
    const { vault, workspace } = this.app;
    // Never by its name alone (`openLinkText`), which creates the note when it is gone.
    const file =
      vault.getFileByPath(path) ?? vault.getMarkdownFiles().find((note) => note.path.normalize('NFC') === path);
    if (file) await workspace.getLeaf(Keymap.isModEvent(event)).openFile(file);
    else new Notice(this.messages.missingNote);
  }

  /** Obsidian's own settings are read at the click: they decide what is written, and may have changed since. */
  private async openTodaysDaily(event: MouseEvent) {
    const path = await todaysDaily(dailyVault(this.app.vault), await this.readSettings(), new Date());
    await this.openNote(path.normalize('NFC'), event);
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
  /** A click opens its note in the desk's own tab, and Obsidian's Back returns to the desk. */
  override navigation = true;
  private pane: MountedPane | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly content: { pane: PaneProps; name: string; comeBack: () => void },
  ) {
    super(leaf);
  }

  override getViewType() {
    return VIEW_TYPE;
  }

  override getDisplayText() {
    return this.content.name;
  }

  override getIcon() {
    return ICON;
  }

  override onOpen() {
    this.contentEl.addClass('kasten-view');
    const host = this.contentEl.createDiv({ cls: 'kasten-host' });
    const pane = mountPane(host, { css: paneCss, ...this.content.pane });
    const followTheme = () => pane.setTheme(host.ownerDocument.body.hasClass('theme-dark') ? 'dark' : 'light');
    followTheme();
    this.registerEvent(this.app.workspace.on('css-change', followTheme));
    this.pane = pane;
    this.tellComingBack();
    return Promise.resolve();
  }

  override onClose() {
    this.pane?.unmount();
    return Promise.resolve();
  }

  /**
   * No public event tells that Obsidian's settings changed. They open in a window of their own, so they are looked at
   * again when the user comes back from it to the window the desk is in, or to the desk's tab (docs/adr/0002).
   */
  private tellComingBack() {
    const { comeBack } = this.content;
    const listenTo = (win: Window) => this.registerDomEvent(win, 'focus', comeBack);
    listenTo(this.contentEl.win);
    this.register(this.contentEl.onWindowMigrated(listenTo));
    this.registerEvent(
      this.app.workspace.on('active-leaf-change', (leaf) => {
        if (leaf === this.leaf) comeBack();
      }),
    );
  }
}

class KastenSettingTab extends PluginSettingTab {
  constructor(
    plugin: KastenPlugin,
    private readonly store: SettingsStore,
    private readonly language: Language,
  ) {
    super(plugin.app, plugin);
    this.icon = ICON;
  }

  override getSettingDefinitions() {
    const messages = settingsMessagesFor(this.language);
    return settingsPage({
      store: this.store,
      messages,
      folders: () => this.app.vault.getAllFolders().map(({ path }) => path.normalize('NFC')),
      pickFolder: (folders, picked) =>
        new FolderPicker(this.app, { folders, picked, prompt: messages.pickFolder }).open(),
      redraw: () => this.update(),
    });
  }
}

class FolderPicker extends FuzzySuggestModal<string> {
  constructor(
    app: App,
    private readonly choice: { folders: string[]; picked: (folder: string) => void; prompt: string },
  ) {
    super(app);
    this.setPlaceholder(choice.prompt);
  }

  override getItems() {
    return this.choice.folders;
  }

  override getItemText(folder: string) {
    return folder;
  }

  override onChooseItem(folder: string) {
    this.choice.picked(folder);
  }
}

function languageOfObsidian(): Language {
  const language = getLanguage();
  return isLanguage(language) ? language : 'en';
}

/** The only writing the plugin does, through Obsidian's own API (docs/adr/0005). */
function dailyVault(vault: Vault): DailyVault {
  return {
    notes: () => vault.getMarkdownFiles().map(({ path }) => path),
    folders: () => vault.getAllFolders().map(({ path }) => path),
    read: async (path) => {
      const file = vault.getFileByPath(path);
      if (!file) throw new UnusableDailyError('noTemplate');
      return await vault.cachedRead(file);
    },
    create: async (path, content) => {
      const folder = path.split('/').slice(0, -1).join('/');
      if (folder && !vault.getFolderByPath(folder)) await vault.createFolder(folder);
      await vault.create(path, content);
    },
  };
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

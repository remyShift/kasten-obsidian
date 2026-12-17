import {
  debounce,
  FuzzySuggestModal,
  getLanguage,
  ItemView,
  Keymap,
  MarkdownView,
  moment,
  Notice,
  Plugin,
  PluginSettingTab,
  Scope,
  TFile,
  type App,
  type Vault,
  type ViewState,
  type ViewStateResult,
  type WorkspaceLeaf,
} from 'obsidian';
import { isLanguage, type Language } from '@/shared/i18n/language';
import { creationTimeMs } from '@/vault-index/vault-files';
import { todaysDaily } from './daily/todays-daily';
import { LiveIndex } from './live-index/live-index';
import type { VaultEvent, VaultFile } from './live-index/vault-notes';
import { paneMessagesFor } from './pane/messages';
import { mountPane, type MountedPane } from './pane/mount-pane';
import { DESK, pageFrom, PROJECTS, samePage, type Page } from './pane/pages';
import paneCss from './pane/pane.css';
import type { PaneProps } from './pane/Pane';
import { teachDatesOf } from './settings/date-locale';
import { settingsMessagesFor } from './settings/messages';
import { choose, chosen } from './settings/projects-group';
import { settingsPage } from './settings/settings-page';
import { SettingsStore } from './settings/settings-store';
import { readVaultSettings } from './settings/vault-settings';
import { vaultAccess, type VaultFiles } from './vault-access/vault-access';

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
  private readonly vaultAccess = vaultAccess(vaultFiles(this.app));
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

    const pane: TabProps = {
      liveIndex,
      language,
      vault: this.vaultAccess,
      hasFile: (path) => this.app.vault.getFileByPath(path) !== null,
      openNote: (path, event) => void this.openNote(path, event),
      openTodaysDaily: (event) => this.openTodaysDaily(event),
      openSettings: () => this.openSettings(),
      followDialog: () => this.silenceShortcuts(),
    };
    const comeBack = () => void liveIndex.followSettings();
    this.registerView(VIEW_TYPE, (leaf) => new KastenView(leaf, { pane, name: messages.name, comeBack }));
    this.addRibbonIcon(ICON, messages.openDesk, () => void this.openTab(DESK));
    this.addCommand({ id: 'open-desk', name: messages.openDesk, callback: () => void this.openTab(DESK) });
    this.addCommand({ id: 'open-projects', name: messages.openProjects, callback: () => void this.openTab(PROJECTS) });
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
    // Obsidian's own files are hidden from the vault's index: only its adapter reads them.
    return readVaultSettings((path) => vault.adapter.read(`${vault.configDir}/${path}`), {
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
    const notes = () => this.app.vault.getMarkdownFiles().map(({ path }) => path);
    const path = await todaysDaily({ ...this.vaultAccess, notes }, await this.readSettings(), new Date());
    await this.openNote(path.normalize('NFC'), event);
  }

  /** Obsidian's public API opens no settings: without this way of its own, a message says where they are (docs/adr/0012). */
  private openSettings() {
    const { setting } = this.app as AppWithSettings;
    if (!setting?.open || !setting.openTabById) return void new Notice(this.messages.settingsElsewhere);
    setting.open();
    setting.openTabById(this.manifest.id);
  }

  /** Keeps Obsidian's shortcuts from acting behind a dialog of the pane, until what it gives back is called. */
  private silenceShortcuts() {
    const scope = new Scope();
    this.app.keymap.pushScope(scope);
    return () => this.app.keymap.popScope(scope);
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

  /** In the tab already on this page, else in the first one there is, whose Back then returns to what it showed. */
  private async openTab(page: Page) {
    const { workspace } = this.app;
    const leaves = workspace.getLeavesOfType(VIEW_TYPE);
    const showing = leaves.find((leaf) => samePage(pageFrom(leaf.getViewState().state), page));
    const leaf = showing ?? leaves[0] ?? workspace.getLeaf('tab');
    await leaf.setViewState(tabOn(page));
    await workspace.revealLeaf(leaf);
  }
}

type AppWithSettings = App & { setting?: { open?: () => void; openTabById?: (id: string) => void } };

/** What every tab draws with; each opens its pages itself. */
type TabProps = Omit<PaneProps, 'openPage'>;

const tabOn = (page: Page): ViewState => ({ type: VIEW_TYPE, state: { ...page }, active: true });

class KastenView extends ItemView {
  /** A click opens its note in the tab itself, and Obsidian's Back returns to the page. */
  override navigation = true;
  private pane: MountedPane | null = null;
  private page: Page | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly content: { pane: TabProps; name: string; comeBack: () => void },
  ) {
    super(leaf);
  }

  override getViewType() {
    return VIEW_TYPE;
  }

  override getDisplayText() {
    return this.page?.page === 'project' ? this.page.name : this.content.name;
  }

  override getIcon() {
    return ICON;
  }

  override getState() {
    return { ...super.getState(), ...this.page };
  }

  /** Called when the tab opens, comes back from the last session, or goes to another page (docs/adr/0011). */
  override async setState(state: unknown, result: ViewStateResult) {
    const page = pageFrom(state);
    if (!this.page || !samePage(this.page, page)) {
      // Obsidian reads its own object back: the page left enters the tab's history only when this says so.
      Object.assign(result, { history: this.page !== null });
      this.page = page;
      this.pane?.show(page);
    }
    await super.setState(state, result);
  }

  override onOpen() {
    this.contentEl.addClass('kasten-view');
    const host = this.contentEl.createDiv({ cls: 'kasten-host' });
    const openPage: PaneProps['openPage'] = (page, event) => {
      const newTab = Keymap.isModEvent(event);
      const leaf = newTab ? this.app.workspace.getLeaf(newTab) : this.leaf;
      void leaf.setViewState(tabOn(page));
    };
    const pane = mountPane(host, { css: paneCss, ...this.content.pane, openPage });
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
      notes: () => this.app.vault.getMarkdownFiles().map(({ path }) => path.normalize('NFC')),
      pickFolder: (folders, picked) =>
        new FolderPicker(this.app, { folders, picked, prompt: messages.pickFolder }).open(),
      redraw: () => this.update(),
    });
  }

  /** The settings are the store's, where Obsidian would look in a field of the plugin. */
  override getControlValue(key: string) {
    return chosen(this.store, key);
  }

  override setControlValue(key: string, value: unknown) {
    return choose(this.store, key, value);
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

/** All the plugin reads and writes by path, through Obsidian's own API (docs/adr/0010). */
function vaultFiles({ vault, workspace }: App): VaultFiles {
  const fileAt = (path: string) => {
    const file = vault.getFileByPath(path);
    if (!file) throw new Error(`No file at ${path}`);
    return file;
  };
  return {
    files: () => vault.getFiles().map(({ path }) => path),
    folders: () => vault.getAllFolders().map(({ path }) => path),
    read: async (path) => await vault.cachedRead(fileAt(path)),
    process: async (path, change) => {
      const file = fileAt(path);
      // What is typed and not saved yet would be merged with the change, letter by letter.
      const views = workspace.getLeavesOfType('markdown').map(({ view }) => view);
      for (const view of views) if (view instanceof MarkdownView && view.file === file) await view.save();
      await vault.process(file, change);
    },
    create: async (path, text) => void (await vault.create(path, text)),
    createFolder: async (path) => void (await vault.createFolder(path)),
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

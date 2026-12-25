import { debounce, FileView, getLanguage, Keymap, moment, Notice, Plugin, Scope, TFile, type App } from 'obsidian';
import { isLanguage, type Language } from '@/shared/i18n/language';
import { GitHistory } from '../activity/git-history';
import { GitProgram } from '../activity/git-program';
import { AnswerHistory } from '../archivist/answer-history';
import { Archivist } from '../archivist/archivist';
import { ArchivistChoicesStore } from '../archivist/archivist-choices';
import { cardFiling } from '../capture/card-filing';
import { todaysDaily } from '../daily/todays-daily';
import { LiveIndex } from '../live-index/live-index';
import type { VaultEvent } from '../live-index/vault-notes';
import { paneMessagesFor } from '../pane/messages';
import { withMostCited } from '../pane/most-cited';
import { followPinnedTabs, pageCommands, type PageCommand } from '../pane/page-commands';
import { corkboardOn, DESK, pageFrom, pluginOn, samePage, type Page } from '../pane/pages';
import { teachDatesOf } from '../settings/date-locale';
import { PLUGIN_IDS, pluginsOf } from '../settings/plugin-choices';
import { SettingsStore } from '../settings/settings-store';
import { languageOfVault, spokenLanguage } from '../settings/vault-choices';
import { readVaultSettings } from '../settings/vault-settings';
import { vaultAccess } from '../vault-access/vault-access';
import { KastenSettingTab } from './settings-tab';
import { textDrawer } from './text-drawer';
import { folderOf, localDevice, newNoteFolder, noteAt, vaultFile, vaultFiles } from './vault-files';
import { ICON, KastenView, tabOn, VIEW_TYPE, type TabProps } from './view';

/** A name being typed changes the settings at each key: the vault is read again once it stops. */
const TYPING_PAUSE_MS = 500;

/** What the plugin adds to Obsidian, and what the rest of it takes from there (docs/adr/0001). */
export default class KastenPlugin extends Plugin {
  private readonly languageOfObsidian: Language = languageOfObsidian();
  private shownLanguage: Language | null = null;
  private readonly liveIndex = new LiveIndex({
    vault: {
      list: () => this.app.vault.getMarkdownFiles().map((file) => vaultFile(this.app.vault, file)),
      files: () => this.app.vault.getFiles().map(({ path }) => path.normalize('NFC')),
    },
    readSettings: () => this.readSettings(),
  });
  private readonly vaultAccess = vaultAccess(vaultFiles(this.app));
  private readonly store = new SettingsStore({
    save: (saved) => this.saveData(saved).catch(() => void new Notice(this.messages.settingsNotSaved)),
    apply: debounce(() => void this.liveIndex.rebuild(), TYPING_PAUSE_MS, true),
  });
  private readonly fileCard = cardFiling({
    vault: this.vaultAccess,
    readSettings: () => this.readSettings(),
    folder: () => this.store.settings.captureFolder || newNoteFolder(this.app),
  });
  private readonly archivist = new Archivist({
    liveIndex: this.liveIndex,
    vault: this.vaultAccess,
    choices: new ArchivistChoicesStore(localDevice(this.app)),
    history: new AnswerHistory(localDevice(this.app)),
    fileCard: this.fileCard,
  });
  private readonly gitProgram = new GitProgram(localDevice(this.app));
  private readonly gitHistory = new GitHistory({
    program: this.gitProgram,
    vaultFolder: () => folderOf(this.app.vault),
  });
  /** Not `settingTab`: Obsidian keeps its own under that name, and empties it when the plugin is turned off. */
  private readonly settingsOnScreen = new KastenSettingTab(
    this,
    {
      store: this.store,
      choices: this.archivist.choices,
      gitProgram: this.gitProgram,
      deducedDateFormat: () => this.deducedDateFormat(),
    },
    {
      spoken: () => this.language,
      ofVault: () => languageOfVault(this.store.settings, this.languageOfObsidian),
    },
  );

  private get language() {
    return spokenLanguage(this.store.settings, this.languageOfObsidian);
  }

  private get messages() {
    return paneMessagesFor(this.language);
  }

  override async onload() {
    const { liveIndex, store, archivist, gitHistory } = this;
    teachDatesOf(moment.locale(), moment.localeData());
    this.register(() => liveIndex.close());
    this.register(() => void archivist.close());
    this.register(() => gitHistory.close());
    this.registerEvent(this.app.workspace.on('quit', (tasks) => tasks.add(() => archivist.close())));
    store.load(await this.loadData());
    // The commands and the ribbon keep it: Obsidian takes their names once.
    const { messages, language } = this;
    this.shownLanguage = language;

    const pane: TabProps = {
      liveIndex,
      vault: this.vaultAccess,
      archivist,
      gitHistory,
      fileCard: this.fileCard,
      ownSettings: () => store.settings,
      texts: textDrawer(this.app),
      hasFile: (path) => this.app.vault.getFileByPath(path) !== null,
      askToDelete: (path) => this.askToDelete(path),
      openNote: (path, event) => void this.openNote(path, event),
      openTodaysDaily: (event) => this.openTodaysDaily(event),
      openSettings: () => this.openSettings(),
      // Obsidian hands it to the browser.
      openLink: (url) => void window.open(url),
      followDialog: () => this.silenceShortcuts(),
    };
    const comeBack = () => this.comeBack();
    this.registerView(VIEW_TYPE, (leaf) => new KastenView(leaf, { pane, language: () => this.language, comeBack }));
    this.addRibbonIcon(ICON, messages.openDesk, () => void this.openTab(DESK));
    this.addCommands();
    this.addSettingTab(this.settingsOnScreen);
    this.showDeducedDateFormat();
    this.register(store.follow('language', () => this.followLanguage()));
    // Before the layout is ready, Obsidian sends a `create` for every file it loads.
    this.app.workspace.onLayoutReady(() => {
      this.follow((event) => liveIndex.record(event));
      void liveIndex.rebuild();
    });
  }

  /** To the pane, from Obsidian's settings or from another window: nothing tells that they or the commits changed. */
  private comeBack() {
    void this.liveIndex.followSettings();
    void this.gitHistory.look();
  }

  /** On screen, and in the settings, whose rows Obsidian draws from what it was last given. */
  private followLanguage() {
    const { language } = this;
    if (language === this.shownLanguage) return;
    this.shownLanguage = language;
    this.settingsOnScreen.update();
    for (const { view } of this.app.workspace.getLeavesOfType(VIEW_TYPE)) if (view instanceof KastenView) view.speak();
  }

  private deducedDateFormat() {
    return this.liveIndex.getSnapshot().index?.dateFormat.format ?? '';
  }

  /** Obsidian draws the settings from what it was last given, the first time before the notes are read. */
  private showDeducedDateFormat() {
    let shown = this.deducedDateFormat();
    const follow = () => {
      const found = this.deducedDateFormat();
      if (found === shown) return;
      shown = found;
      this.settingsOnScreen.update();
    };
    this.register(this.liveIndex.subscribe(follow));
  }

  private addCommands() {
    const { liveIndex, messages, store } = this;
    this.addPageCommands();
    for (const id of PLUGIN_IDS)
      this.addCommand({
        id: `open-${id}`,
        name: messages.openPlugin[id],
        // Only once it has a folder: its page has nothing to show before.
        checkCallback: (checking) => {
          const isSetUp = pluginsOf(store.settings).some((plugin) => plugin.id === id);
          if (isSetUp && !checking) void this.openTab(pluginOn(id));
          return isSetUp;
        },
      });
    this.addCommand({ id: 'new-card', name: messages.writeCard, callback: () => void this.writeCard() });
    this.addCommand({
      id: 'show-on-corkboard',
      name: messages.showOnCorkboard,
      checkCallback: (checking) => {
        const path = this.noteInFront();
        if (path !== null && !checking) void this.openTab(corkboardOn(path));
        return path !== null;
      },
    });
    this.addCommand({
      id: 'rebuild-index',
      name: messages.rebuildIndex,
      callback: () => void liveIndex.rebuild(),
    });
  }

  /** One for each page and each pinned tab, whether its tab is hidden or not (docs/adr/0027). */
  private addPageCommands() {
    const { liveIndex, messages, store } = this;
    const add = ({ id, name, page }: PageCommand) =>
      void this.addCommand({ id, name, callback: () => void this.openTab(page) });
    for (const command of pageCommands(messages)) add(command);
    const commands = { add, remove: (id: string) => this.removeCommand(id) };
    this.register(followPinnedTabs({ liveIndex, ownSettings: () => store.settings, messages, commands }));
  }

  /**
   * The settings file was written from outside, by a sync for example. The rows on screen stand for the settings before:
   * they are drawn again at once, without waiting for the vault to be read.
   */
  override async onExternalSettingsChange() {
    this.store.load(await this.loadData());
    this.settingsOnScreen.update();
    this.followLanguage();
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

  private async openNote(path: string, event: MouseEvent | null) {
    // Never by its name alone (`openLinkText`), which creates the note when it is gone.
    const file = noteAt(this.app.vault, path);
    if (file) await this.app.workspace.getLeaf(Keymap.isModEvent(event)).openFile(file);
    else new Notice(this.messages.missingNote);
  }

  /** Not the last note that was open, which Obsidian names while another kind of tab is in front. */
  private noteInFront(): string | null {
    const path = this.app.workspace.getActiveViewOfType(FileView)?.file?.path.normalize('NFC');
    return path !== undefined && this.liveIndex.holds(path) ? path : null;
  }

  /** The question is Obsidian's own, and the note goes where its settings say. */
  private async askToDelete(path: string) {
    const file = noteAt(this.app.vault, path);
    if (!file) throw new Error(`No note at ${path}`);
    return this.app.fileManager.promptForDeletion(file);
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
  private async openTab(asked: Page) {
    const { workspace } = this.app;
    const page = withMostCited(asked, this.liveIndex.getSnapshot().index);
    const leaves = workspace.getLeavesOfType(VIEW_TYPE);
    const showing = leaves.find((leaf) => samePage(pageFrom(leaf.getViewState().state), page));
    const leaf = showing ?? leaves[0] ?? workspace.getLeaf('tab');
    if (leaf.view instanceof KastenView && !(await leaf.view.mayLeave())) return;
    await leaf.setViewState(tabOn(page));
    await workspace.revealLeaf(leaf);
  }

  /** Over the page of the tab in front, else of another one of Kasten's, else over the desk. */
  private async writeCard() {
    const { workspace } = this.app;
    const inFront = workspace.getActiveViewOfType(KastenView);
    if (inFront) return inFront.writeCard();
    if (workspace.getLeavesOfType(VIEW_TYPE).length === 0) await this.openTab(DESK);
    const [leaf] = workspace.getLeavesOfType(VIEW_TYPE);
    if (!leaf) return;
    await workspace.revealLeaf(leaf);
    if (leaf.view instanceof KastenView) leaf.view.writeCard();
  }
}

type AppWithSettings = App & { setting?: { open?: () => void; openTabById?: (id: string) => void } };

function languageOfObsidian(): Language {
  const language = getLanguage();
  return isLanguage(language) ? language : 'en';
}

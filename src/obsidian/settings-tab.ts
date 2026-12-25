import { FuzzySuggestModal, PluginSettingTab, type App, type Plugin } from 'obsidian';
import type { Language } from '@/shared/i18n/language';
import { chooseForActivity, chosenForActivity } from '../settings/activity-group';
import { chooseForArchivist, chosenForArchivist } from '../settings/archivist-group';
import { settingsMessagesFor } from '../settings/messages';
import { pluginsOf } from '../settings/plugin-choices';
import { chooseForPlugins, chosenForPlugins } from '../settings/plugins-group';
import { choose, chosen } from '../settings/projects-group';
import { settingsPage, type SettingsPageOptions } from '../settings/settings-page';
import { chooseForVault, chosenForVault } from '../settings/vault-group';
import { ICON } from './view';

/** The page of `settings-page.ts`, as Obsidian draws it. */
export class KastenSettingTab extends PluginSettingTab {
  constructor(
    plugin: Plugin,
    private readonly kept: Pick<SettingsPageOptions, 'store' | 'choices' | 'gitProgram' | 'deducedDateFormat'>,
    private readonly languages: { spoken: () => Language; ofVault: () => Language },
  ) {
    super(plugin.app, plugin);
    this.icon = ICON;
  }

  override getSettingDefinitions() {
    const language = this.languages.spoken();
    const messages = settingsMessagesFor(language);
    const page = settingsPage({
      ...this.kept,
      messages,
      language,
      languageOfVault: this.languages.ofVault(),
      folders: () => this.app.vault.getAllFolders().map(({ path }) => path.normalize('NFC')),
      notes: () => this.app.vault.getMarkdownFiles().map(({ path }) => path.normalize('NFC')),
      pickFolder: (folders, picked) =>
        new FolderPicker(this.app, { folders, picked, prompt: messages.pickFolder }).open(),
      redraw: () => this.update(),
    });
    // Obsidian keeps what a list it already drew says when it is empty: in another language, it is another list.
    return page.map((item) => ('id' in item ? { ...item, id: `${item.id} ${language}` } : item));
  }

  /** The settings are in the stores, where Obsidian would look in a field of the plugin. */
  override getControlValue(key: string) {
    const { store, choices, gitProgram } = this.kept;
    return (
      chosen(store, key) ??
      chosenForVault(store, key) ??
      chosenForPlugins(store, key) ??
      chosenForArchivist(choices, key) ??
      chosenForActivity(gitProgram, key)
    );
  }

  override async setControlValue(key: string, value: unknown) {
    const { store, choices, gitProgram } = this.kept;
    chooseForActivity(gitProgram, key, value);
    chooseForArchivist(choices, key, value);
    const vaultLanguage = this.languages.ofVault();
    await chooseForVault(store, key, value);
    await choose(store, key, value);
    const { length: tabs } = pluginsOf(store.settings);
    await chooseForPlugins(store, key, value);
    // The list of the tabs has one more, or one less; or the names in grey are in another language.
    if (pluginsOf(store.settings).length !== tabs || this.languages.ofVault() !== vaultLanguage) this.update();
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

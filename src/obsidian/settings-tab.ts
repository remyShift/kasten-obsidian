import { FuzzySuggestModal, PluginSettingTab, type App, type Plugin } from 'obsidian';
import type { Language } from '@/shared/i18n/language';
import { chooseForActivity, chosenForActivity } from '../settings/activity-group';
import { chooseForArchivist, chosenForArchivist } from '../settings/archivist-group';
import { settingsMessagesFor } from '../settings/messages';
import { choose, chosen } from '../settings/projects-group';
import { settingsPage, type SettingsPageOptions } from '../settings/settings-page';
import { chooseForVault, chosenForVault } from '../settings/vault-group';
import { ICON } from './view';

/** The page of `settings-page.ts`, as Obsidian draws it. */
export class KastenSettingTab extends PluginSettingTab {
  constructor(
    plugin: Plugin,
    private readonly kept: Pick<SettingsPageOptions, 'store' | 'choices' | 'gitProgram' | 'deducedDateFormat'>,
    private readonly language: Language,
  ) {
    super(plugin.app, plugin);
    this.icon = ICON;
  }

  override getSettingDefinitions() {
    const messages = settingsMessagesFor(this.language);
    return settingsPage({
      ...this.kept,
      messages,
      language: this.language,
      folders: () => this.app.vault.getAllFolders().map(({ path }) => path.normalize('NFC')),
      notes: () => this.app.vault.getMarkdownFiles().map(({ path }) => path.normalize('NFC')),
      pickFolder: (folders, picked) =>
        new FolderPicker(this.app, { folders, picked, prompt: messages.pickFolder }).open(),
      redraw: () => this.update(),
    });
  }

  /** The settings are in the stores, where Obsidian would look in a field of the plugin. */
  override getControlValue(key: string) {
    const { store, choices, gitProgram } = this.kept;
    return (
      chosen(store, key) ??
      chosenForVault(store, key) ??
      chosenForArchivist(choices, key) ??
      chosenForActivity(gitProgram, key)
    );
  }

  override async setControlValue(key: string, value: unknown) {
    const { store, choices, gitProgram } = this.kept;
    chooseForActivity(gitProgram, key, value);
    chooseForArchivist(choices, key, value);
    await chooseForVault(store, key, value);
    await choose(store, key, value);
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

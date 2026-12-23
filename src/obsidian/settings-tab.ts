import { FuzzySuggestModal, PluginSettingTab, type App, type Plugin } from 'obsidian';
import type { Language } from '@/shared/i18n/language';
import type { ArchivistChoicesStore } from '../archivist/archivist-choices';
import { chooseForArchivist, chosenForArchivist } from '../settings/archivist-group';
import { settingsMessagesFor } from '../settings/messages';
import { choose, chosen } from '../settings/projects-group';
import { settingsPage } from '../settings/settings-page';
import type { SettingsStore } from '../settings/settings-store';
import { ICON } from './view';

/** The page of `settings-page.ts`, as Obsidian draws it. */
export class KastenSettingTab extends PluginSettingTab {
  constructor(
    plugin: Plugin,
    private readonly kept: { store: SettingsStore; choices: ArchivistChoicesStore },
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
      folders: () => this.app.vault.getAllFolders().map(({ path }) => path.normalize('NFC')),
      notes: () => this.app.vault.getMarkdownFiles().map(({ path }) => path.normalize('NFC')),
      pickFolder: (folders, picked) =>
        new FolderPicker(this.app, { folders, picked, prompt: messages.pickFolder }).open(),
      redraw: () => this.update(),
    });
  }

  /** The settings are in the stores, where Obsidian would look in a field of the plugin. */
  override getControlValue(key: string) {
    return chosen(this.kept.store, key) ?? chosenForArchivist(this.kept.choices, key);
  }

  override setControlValue(key: string, value: unknown) {
    chooseForArchivist(this.kept.choices, key, value);
    return choose(this.kept.store, key, value);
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

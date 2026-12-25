import type { Language } from '@/shared/i18n/language';
import { paneMessagesFor } from '../pane/messages';
import { NO_PLUGIN_CHOICES, PLUGIN_IDS, withPluginChoice, type PluginChoices, type PluginId } from './plugin-choices';
import { RefusedSetting, valueOrRefusal } from './setting-rules';
import type { SettingsStore } from './settings-store';
import { reasonAgainstFolder, type VaultContents } from './vault-contents';

export interface PluginGroupsOptions extends VaultContents {
  store: SettingsStore;
  language: Language;
  /** The one Timetable's note is named in when it has no name of its own (docs/adr/0022, 0025). */
  languageOfVault: Language;
}

type Field = keyof PluginChoices;
type TypedField = Exclude<Field, `${PluginId}On`>;

/** A group for each page, in fields Obsidian draws, checks and keeps through the functions below. */
export function pluginGroups(options: PluginGroupsOptions) {
  const { store, messages, language, languageOfVault } = options;
  const { pluginNames } = paneMessagesFor(language);
  const typedRow = <Type extends 'text' | 'folder'>(type: Type, key: TypedField, placeholder: string) => ({
    name: messages[key],
    desc: messages[`${key}Hint`],
    control: { type, key, placeholder, validate: (value: string) => reasonAgainst(options, key, value) },
  });
  const rows: Record<PluginId, ReturnType<typeof typedRow>[]> = {
    tracking: [typedRow('folder', 'trackingFolder', ''), typedRow('text', 'trackingLabel', pluginNames.tracking)],
    timetable: [
      typedRow('folder', 'timetableFolder', ''),
      typedRow('text', 'timetableLabel', pluginNames.timetable),
      typedRow('text', 'timetableNote', paneMessagesFor(languageOfVault).timetableNote),
    ],
  };
  return PLUGIN_IDS.map((id) => {
    const key = `${id}On` as const;
    const turnedOn = { name: messages[key], desc: messages[`${key}Hint`], control: { type: 'toggle' as const, key } };
    // Asked at each drawing: the rest of the group shows once the page is on.
    const visible = () => store.settings[key];
    return {
      type: 'group' as const,
      heading: pluginNames[id],
      items: [turnedOn, ...rows[id].map((row) => ({ ...row, visible }))],
    };
  });
}

/** What a field shows; undefined when the setting is none of these. */
export const chosenForPlugins = ({ settings }: SettingsStore, key: string): string | boolean | undefined =>
  isField(key) ? settings[key] : undefined;

/** Keeps what a field holds once it was found right. */
export async function chooseForPlugins(store: SettingsStore, key: string, value: unknown): Promise<void> {
  if (isField(key)) await store.change(withPluginChoice(store.settings, key, value));
}

const isField = (key: string): key is Field => Object.hasOwn(NO_PLUGIN_CHOICES, key);

/** Beside its rule, a folder chosen here is one the vault holds. */
function reasonAgainst(options: PluginGroupsOptions, key: TypedField, value: string): string | undefined {
  const { store, messages } = options;
  const changed = valueOrRefusal(() => withPluginChoice(store.settings, key, value));
  if (changed instanceof RefusedSetting) return changed.reasonIn(messages);
  const isFolder = key === 'trackingFolder' || key === 'timetableFolder';
  return isFolder ? reasonAgainstFolder(options, changed[key]) : undefined;
}

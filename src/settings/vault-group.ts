import { RefusedSetting, valueOrRefusal } from './setting-rules';
import type { SettingsStore } from './settings-store';
import { NO_VAULT_CHOICES, withVaultChoice, type VaultChoices } from './vault-choices';
import { isNote, reasonAgainstFolder, reasonAgainstNote, type VaultContents } from './vault-contents';

export interface VaultGroupOptions extends VaultContents {
  store: SettingsStore;
}

type Field = keyof VaultChoices;

/** The settings of the vault as a whole, in fields Obsidian draws, checks and keeps through the functions below. */
export function vaultGroup(options: VaultGroupOptions) {
  const { messages } = options;
  const typedRow = <Type extends 'text' | 'textarea' | 'folder' | 'file'>(
    type: Type,
    key: Field,
    placeholder: string,
  ) => ({
    name: messages[key],
    desc: messages[`${key}Hint`],
    control: { type, key, placeholder, validate: (value: string) => reasonAgainst(options, key, value) },
  });
  const template = typedRow('file', 'captureTemplate', messages.captureTemplateExample);
  return {
    type: 'group' as const,
    heading: messages.vault,
    items: [
      {
        name: messages.vaultLanguage,
        desc: messages.vaultLanguageHint,
        control: { type: 'dropdown' as const, key: 'vaultLanguage' as const, options: messages.languages },
      },
      typedRow('text', 'owner', messages.ownerExample),
      typedRow('textarea', 'excludedPatterns', PATTERN_EXAMPLE),
      typedRow('folder', 'dailyFolder', messages.dailyFolderExample),
      typedRow('text', 'dailyFormat', DAILY_FORMAT_EXAMPLE),
      typedRow('folder', 'captureFolder', messages.captureFolderExample),
      { ...template, control: { ...template.control, filter: isNote } },
    ],
  };
}

const PATTERN_EXAMPLE = '**/_template.md';
const DAILY_FORMAT_EXAMPLE = 'YYYY/MMMM/DD-MM-YYYY';

/** What a field shows; undefined when the setting is none of these. */
export function chosenForVault({ settings }: SettingsStore, key: string): string | undefined {
  if (!isField(key)) return undefined;
  const value = settings[key];
  return Array.isArray(value) ? value.join('\n') : value;
}

/** Keeps what a field holds once it was found right. */
export async function chooseForVault(store: SettingsStore, key: string, value: unknown): Promise<void> {
  if (isField(key)) await store.change(withVaultChoice(store.settings, key, typed(key, value)));
}

const isField = (key: string): key is Field => Object.hasOwn(NO_VAULT_CHOICES, key);

const typed = (key: Field, value: unknown) => (key === 'excludedPatterns' ? String(value).split('\n') : value);

/** Beside its rule, a folder or a note chosen here is one the vault holds. */
function reasonAgainst(options: VaultGroupOptions, key: Field, value: string): string | undefined {
  const { store, messages } = options;
  const changed = valueOrRefusal(() => withVaultChoice(store.settings, key, typed(key, value)));
  if (changed instanceof RefusedSetting) return changed.reasonIn(messages);
  if (key === 'captureFolder' || key === 'dailyFolder') return reasonAgainstFolder(options, changed[key]);
  return key === 'captureTemplate' ? reasonAgainstNote(options, changed.captureTemplate) : undefined;
}

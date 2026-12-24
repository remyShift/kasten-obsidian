import type { SettingsMessages } from './messages';
import { RefusedSetting, valueOrRefusal } from './setting-rules';
import type { SettingsStore } from './settings-store';
import { NO_VAULT_CHOICES, withVaultChoice, type VaultChoices } from './vault-choices';

export interface VaultGroupOptions {
  store: SettingsStore;
  messages: SettingsMessages;
}

type Field = keyof VaultChoices;

/** The settings of the vault as a whole, in fields Obsidian draws, checks and keeps through the functions below. */
export function vaultGroup({ store, messages }: VaultGroupOptions) {
  const typedRow = <Type extends 'text' | 'textarea'>(type: Type, key: Field, placeholder: string) => ({
    name: messages[key],
    desc: messages[`${key}Hint`],
    control: {
      ...{ type, key, placeholder },
      validate: (value: string) => {
        const changed = valueOrRefusal(() => withVaultChoice(store.settings, key, typed(key, value)));
        return changed instanceof RefusedSetting ? changed.reasonIn(messages) : undefined;
      },
    },
  });
  return {
    type: 'group' as const,
    heading: messages.vault,
    items: [
      typedRow('text', 'owner', messages.ownerExample),
      typedRow('textarea', 'excludedPatterns', PATTERN_EXAMPLE),
    ],
  };
}

const PATTERN_EXAMPLE = '**/_template.md';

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

import { folderFrom, RefusedSetting, templateFrom, textOf } from './setting-rules';
import { readChoices, readList, type ReadChoices, type Rules } from './saved-values';

/** What the user chose for the vault as a whole. */
export interface VaultChoices {
  /** Written on the plate, after KASTEN. Empty: KASTEN alone. */
  owner: string;
  /** Beside the excluded folders, which are names: the patterns of the notes left out (docs/adr/0006). */
  excludedPatterns: string[];
  /** Where a card goes once filed. Empty: where Obsidian puts new notes. */
  captureFolder: string;
  /** The path of the note such a card starts from. Empty: a blank page. */
  captureTemplate: string;
}

export const NO_VAULT_CHOICES: VaultChoices = {
  ...{ owner: '', excludedPatterns: [] },
  ...{ captureFolder: '', captureTemplate: '' },
};

const RULES: Rules<VaultChoices> = {
  owner: textOf,
  excludedPatterns: (value) => (Array.isArray(value) ? value.filter(textOf).map(patternFrom) : []),
  captureFolder: (value) => textOf(value) && folderFrom(value, []),
  captureTemplate: templateFrom,
};

/** The choices with this one made; throws the `RefusedSetting` of the rule it breaks. */
export const withVaultChoice = (choices: VaultChoices, key: keyof VaultChoices, value: unknown): VaultChoices => ({
  ...choices,
  [key]: RULES[key](value),
});

/** Those of a file. A pattern that is refused does not take the others down. */
export function readVaultChoices({ excludedPatterns, ...saved }: Record<string, unknown>): ReadChoices<VaultChoices> {
  const patterns = readList<string>('excludedPatterns', excludedPatterns, patternFrom);
  const { choices, refusals } = readChoices(RULES, NO_VAULT_CHOICES, saved);
  return { choices: { ...choices, excludedPatterns: patterns.kept }, refusals: [...refusals, ...patterns.refusals] };
}

/** Composed (NFC) and from the vault's root, as the index writes paths. */
function patternFrom(value: unknown): string {
  const pattern = textOf(value).replace(/^\/+/, '').normalize('NFC');
  if (!pattern) throw new RefusedSetting((messages) => messages.noPattern);
  // Not `!(…)`, which names what a part of a path is not. Alone, `!` would leave out every other note of the vault.
  if (/^!(?!\()/.test(pattern)) throw new RefusedSetting((messages) => messages.bringsBack(pattern));
  return pattern;
}

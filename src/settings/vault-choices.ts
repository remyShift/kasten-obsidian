import { isLanguage, type Language } from '@/shared/i18n/language';
import { folderFrom, RefusedSetting, templateFrom, textOf } from './setting-rules';
import { readChoices, readList, type ReadChoices, type Rules } from './saved-values';

/** Obsidian's own, or one of the plugin's. */
export type LanguageChoice = 'obsidian' | Language;

/** What the user chose for the vault as a whole. */
export interface VaultChoices {
  /** What the plugin shows is written in, and nothing it writes in the vault (docs/adr/0022). */
  language: LanguageChoice;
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
  language: 'obsidian',
  ...{ owner: '', excludedPatterns: [] },
  ...{ captureFolder: '', captureTemplate: '' },
};

const RULES: Rules<VaultChoices> = {
  language: languageFrom,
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

function languageFrom(value: unknown): LanguageChoice {
  if (value === 'obsidian' || isLanguage(value)) return value;
  throw new RefusedSetting((messages) => messages.notAChoice);
}

/** The language the plugin speaks, from the choice made and the one Obsidian is in. */
export const spokenLanguage = ({ language }: Pick<VaultChoices, 'language'>, ofObsidian: Language): Language =>
  language === 'obsidian' ? ofObsidian : language;

/** Composed (NFC) and from the vault's root, as the index writes paths. */
function patternFrom(value: unknown): string {
  const pattern = textOf(value).replace(/^\/+/, '').normalize('NFC');
  if (!pattern) throw new RefusedSetting((messages) => messages.noPattern);
  // Not `!(…)`, which names what a part of a path is not. Alone, `!` would leave out every other note of the vault.
  if (/^!(?!\()/.test(pattern)) throw new RefusedSetting((messages) => messages.bringsBack(pattern));
  return pattern;
}

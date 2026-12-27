import { isLanguage, type Language } from '@/shared/i18n/language';
import { dailyFormatFrom, folderFrom, RefusedSetting, templateFrom, textOf } from './setting-rules';
import { readChoices, readList, type ReadChoices, type Rules } from './saved-values';

export type LanguageChoice = 'obsidian' | Language;

export interface VaultChoices {
  language: LanguageChoice;
  vaultLanguage: LanguageChoice;
  owner: string;
  excludedPatterns: string[];
  dailyFolder: string;
  dailyFormat: string;
  captureFolder: string;
  captureTemplate: string;
}

export const NO_VAULT_CHOICES: VaultChoices = {
  ...{ language: 'obsidian', vaultLanguage: 'obsidian' },
  ...{ owner: '', excludedPatterns: [] },
  ...{ dailyFolder: '', dailyFormat: '' },
  ...{ captureFolder: '', captureTemplate: '' },
};

const RULES: Rules<VaultChoices> = {
  language: languageFrom,
  vaultLanguage: languageFrom,
  owner: textOf,
  excludedPatterns: (value) => (Array.isArray(value) ? value.filter(textOf).map(patternFrom) : []),
  dailyFolder: folderOrNone,
  dailyFormat: dailyFormatFrom,
  captureFolder: folderOrNone,
  captureTemplate: templateFrom,
};

export const withVaultChoice = (choices: VaultChoices, key: keyof VaultChoices, value: unknown): VaultChoices => ({
  ...choices,
  [key]: RULES[key](value),
});

export function readVaultChoices({ excludedPatterns, ...saved }: Record<string, unknown>): ReadChoices<VaultChoices> {
  const patterns = readList<string>('excludedPatterns', excludedPatterns, patternFrom);
  const { choices, refusals } = readChoices(RULES, NO_VAULT_CHOICES, saved);
  return { choices: { ...choices, excludedPatterns: patterns.kept }, refusals: [...refusals, ...patterns.refusals] };
}

function folderOrNone(value: unknown): string {
  return textOf(value) && folderFrom(value, []);
}

function languageFrom(value: unknown): LanguageChoice {
  if (value === 'obsidian' || isLanguage(value)) return value;
  throw new RefusedSetting((messages) => messages.notAChoice);
}

export const spokenLanguage = ({ language }: Pick<VaultChoices, 'language'>, ofObsidian: Language): Language =>
  language === 'obsidian' ? ofObsidian : language;

export const languageOfVault = <Name extends string>(
  { vaultLanguage }: Pick<VaultChoices, 'vaultLanguage'>,
  ofObsidian: Name,
): Name | Language => (vaultLanguage === 'obsidian' ? ofObsidian : vaultLanguage);

function patternFrom(value: unknown): string {
  const pattern = textOf(value).replace(/^\/+/, '').normalize('NFC');
  if (!pattern) throw new RefusedSetting((messages) => messages.noPattern);
  // Not `!(…)`, which names what a part of a path is not. Alone, `!` would leave out every other note of the vault.
  if (/^!(?!\()/.test(pattern)) throw new RefusedSetting((messages) => messages.bringsBack(pattern));
  return pattern;
}

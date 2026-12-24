import type { Language } from '@/shared/i18n/language';
import { en } from './messages-en';
import { fr } from './messages-fr';

export type SettingsMessages = typeof fr;

const MESSAGES: Record<Language, SettingsMessages> = { fr, en };

export function settingsMessagesFor(language: Language): SettingsMessages {
  return MESSAGES[language];
}

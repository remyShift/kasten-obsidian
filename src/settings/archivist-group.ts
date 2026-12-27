import {
  ARCHIVIST_DEFAULTS,
  isArchivistChoice,
  withArchivistChoice,
  type ArchivistChoices,
  type ArchivistChoicesStore,
} from '../archivist/archivist-choices';
import type { SettingsMessages } from './messages';
import { RefusedSetting, valueOrRefusal } from './setting-rules';

export interface ArchivistGroupOptions {
  choices: ArchivistChoicesStore;
  messages: SettingsMessages;
}

const LOCAL_URL_EXAMPLE = 'http://127.0.0.1:11434/v1/chat/completions';

export function archivistGroup({ choices, messages }: ArchivistGroupOptions) {
  const row = <Control>(key: keyof ArchivistChoices, control: Control) => ({
    name: messages[key],
    desc: messages[`${key}Hint`],
    control: { key, ...control },
  });
  const validate = (key: keyof ArchivistChoices) => (value: string) => {
    const changed = valueOrRefusal(() => withArchivistChoice(choices.choices, key, value));
    return changed instanceof RefusedSetting ? changed.reasonIn(messages) : undefined;
  };
  const typedRow = (key: keyof ArchivistChoices, placeholder = '') =>
    row(key, { type: 'text' as const, placeholder, validate: validate(key) });
  const longRow = (key: keyof ArchivistChoices, placeholder = '') =>
    row(key, { type: 'textarea' as const, placeholder, validate: validate(key) });
  return {
    type: 'group' as const,
    heading: messages.archivist,
    items: [
      { name: messages.archivistHere, desc: messages.archivistHereHint },
      row('defaultMode', { type: 'dropdown' as const, options: messages.archivistModes }),
      longRow('instructions'),
      typedRow('claudeCommand', messages.claudeCommandExample),
      typedRow('claudeModel', ARCHIVIST_DEFAULTS.claudeModel),
      typedRow('localUrl', LOCAL_URL_EXAMPLE),
      typedRow('localModel'),
      typedRow('localOptions', '{ "reasoning_effort": "none" }'),
      typedRow('searchCommand'),
      longRow('searchArguments'),
      typedRow('searchTool'),
      typedRow('queryArgument', ARCHIVIST_DEFAULTS.queryArgument),
      typedRow('limitArgument', ARCHIVIST_DEFAULTS.limitArgument),
    ],
  };
}

export const chosenForArchivist = ({ choices }: ArchivistChoicesStore, key: string): string | undefined =>
  isArchivistChoice(key) ? choices[key] : undefined;

export function chooseForArchivist(store: ArchivistChoicesStore, key: string, value: unknown): void {
  if (isArchivistChoice(key)) store.change(withArchivistChoice(store.choices, key, value));
}

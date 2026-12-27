import type { Language } from '@/shared/i18n/language';
import { settingsMessagesFor } from './messages';
import { NO_PROJECT_CHOICES, TIMELINE, withChoice, type ProjectChoices } from './project-choices';
import { RefusedSetting, valueOrRefusal } from './setting-rules';
import type { SettingsStore } from './settings-store';
import { isNote, reasonAgainstFolder, reasonAgainstNote, type VaultContents } from './vault-contents';

export interface ProjectsGroupOptions extends VaultContents {
  store: SettingsStore;
  languageOfVault: Language;
  deducedDateFormat: () => string;
}

type Field = keyof ProjectChoices;

export function projectsGroup(options: ProjectsGroupOptions) {
  const { messages } = options;
  const defaults = settingsMessagesFor(options.languageOfVault);
  const row = <Control>(key: Field, control: Control) => ({
    name: messages[key],
    desc: messages[`${key}Hint`],
    control: { key, ...control },
  });
  const typedRow = <Type extends 'text' | 'folder' | 'file'>(type: Type, key: Field, placeholder: string) =>
    row(key, { type, placeholder, validate: (value: string) => reasonAgainst(options, key, value) });
  const template = typedRow('file', 'taskTemplate', defaults.taskTemplateDefault);
  return {
    type: 'group' as const,
    heading: messages.projects,
    items: [
      typedRow('folder', 'projectsFolder', defaults.projectsFolderDefault),
      typedRow('text', 'tasksFolder', defaults.tasksFolderDefault),
      row('templateMode', { type: 'dropdown' as const, options: messages.templateModes }),
      { ...template, control: { ...template.control, filter: isNote } },
      typedRow('text', 'columns', defaults.columnsDefault),
      typedRow('text', 'timelineStart', TIMELINE.start),
      typedRow('text', 'timelineEnd', TIMELINE.end),
      typedRow('text', 'dateFormat', options.deducedDateFormat()),
    ],
  };
}

export function chosen({ settings }: SettingsStore, key: string): string | undefined {
  if (!isField(key)) return undefined;
  const value = settings[key];
  return Array.isArray(value) ? value.join(`${SEPARATOR} `) : value;
}

export async function choose(store: SettingsStore, key: string, value: unknown): Promise<void> {
  if (isField(key)) await store.change(withChoice(store.settings, key, typed(key, value)));
}

const isField = (key: string): key is Field => Object.hasOwn(NO_PROJECT_CHOICES, key);

const SEPARATOR = ',';
const typed = (key: Field, value: unknown) => (key === 'columns' ? String(value).split(SEPARATOR) : value);

function reasonAgainst(options: ProjectsGroupOptions, key: Field, value: string): string | undefined {
  const { store, messages } = options;
  const changed = valueOrRefusal(() => withChoice(store.settings, key, typed(key, value)));
  if (changed instanceof RefusedSetting) return changed.reasonIn(messages);
  if (key === 'projectsFolder') return reasonAgainstFolder(options, changed.projectsFolder);
  return key === 'taskTemplate' ? reasonAgainstNote(options, changed.taskTemplate) : undefined;
}

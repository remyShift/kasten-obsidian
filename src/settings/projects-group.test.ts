import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultColumns, projectsFolderName } from '@/vault-index/projects';
import { generalTemplateDefault } from '@/authoring/projects';
import { settingsMessagesFor } from './messages';
import { NO_OWN_SETTINGS } from './own-settings';
import { choose, chosen, projectsGroup } from './projects-group';
import { SettingsStore } from './settings-store';
import { readVaultSettings } from './vault-settings';

const en = settingsMessagesFor('en');

let store: SettingsStore;
const save = vi.fn<(saved: object) => Promise<void>>();

beforeEach(() => {
  save.mockReset().mockResolvedValue();
  store = new SettingsStore({ messages: en, save, apply: () => {} });
  store.load(null);
});

const group = () =>
  projectsGroup({
    store,
    messages: en,
    folders: () => ['Travail', 'Travail/Projets réels'],
    notes: () => ['Task.md', 'Templates/Task.md', 'Travail/Idées.md'],
  });

/** What Obsidian does with a value typed in the field of this name: it keeps it, or shows the reason it gets. */
function typeIn(name: string, value: string): string | undefined {
  const control = group().items.find((item) => item.name === name)?.control;
  if (!control) throw new Error(`No field named ${name}`);
  const reason = 'validate' in control ? control.validate(value) : undefined;
  if (!reason) void choose(store, control.key, value);
  return reason;
}

describe('the settings of the projects', () => {
  it('keep what is typed, and show it again', () => {
    expect(typeIn(en.projectsFolder, 'Travail/Projets réels'.normalize('NFD'))).toBeUndefined();
    expect(typeIn(en.tasksFolder, '/')).toBeUndefined();
    expect(typeIn(en.taskTemplate, 'Templates/Task.md')).toBeUndefined();
    expect(typeIn(en.templateMode, 'single')).toBeUndefined();
    expect(typeIn(en.columns, 'Open, In review ,Closed,')).toBeUndefined();
    expect(typeIn(en.timelineStart, 'begins')).toBeUndefined();
    const kept = {
      ...NO_OWN_SETTINGS,
      projectsFolder: 'Travail/Projets réels',
      tasksFolder: '/',
      taskTemplate: 'Templates/Task.md',
      templateMode: 'single',
      columns: ['Open', 'In review', 'Closed'],
      timelineStart: 'begins',
    };
    expect(store.settings).toEqual(kept);
    expect(save).toHaveBeenLastCalledWith(kept);
    expect(chosen(store, 'columns')).toBe('Open, In review, Closed');
    expect(chosen(store, 'projectsFolder')).toBe('Travail/Projets réels');
    expect(chosen(store, 'aSettingOfAnotherVersion')).toBeUndefined();
  });

  it('are left to Kasten again once emptied', () => {
    store.load({
      projectsFolder: 'Travail',
      taskTemplate: 'Templates/Task.md',
      columns: ['Open'],
      timelineEnd: 'ends',
    });
    for (const name of [en.projectsFolder, en.taskTemplate, en.columns, en.timelineEnd])
      expect(typeIn(name, '')).toBeUndefined();
    expect(store.settings).toEqual(NO_OWN_SETTINGS);
  });

  it.each([
    [en.projectsFolder, 'Nowhere', en.noSuchFolder('Nowhere')],
    [en.projectsFolder, '../Other', en.notInVault('../Other')],
    [en.tasksFolder, '.hidden', en.notInVault('.hidden')],
    [en.taskTemplate, 'Templates/Gone.md', en.noSuchNote('Templates/Gone.md')],
    [en.columns, 'Open, Closed, Open', en.columnTwice('Open')],
    [en.columns, 'A,B,C,D,E,F,G,H,I,J,K', en.tooManyColumns(10)],
    [en.timelineStart, 'due', en.sameDates],
    [en.timelineEnd, 'a: b', en.notAProperty('a: b')],
  ])('refuse in "%s" the value "%s", say why, and keep the one before', (name, value, reason) => {
    const { settings } = store;
    expect(typeIn(name, value)).toBe(reason);
    expect(store.settings).toBe(settings);
    expect(save).not.toHaveBeenCalled();
  });

  it('take a template at the root of the vault', () => {
    expect(typeIn(en.taskTemplate, 'Task.md')).toBeUndefined();
    expect(store.settings.taskTemplate).toBe('Task.md');
  });

  it('take a template by its name without its extension', () => {
    expect(typeIn(en.taskTemplate, 'Templates/Task')).toBeUndefined();
    expect(store.settings.taskTemplate).toBe('Templates/Task');
  });
});

describe('what an empty field says it stands for', () => {
  it.each(['fr', 'en'] as const)("is what Kasten takes, in Obsidian's language: %s", async (locale) => {
    const messages = settingsMessagesFor(locale);
    const { projects } = await readVaultSettings(() => Promise.resolve(null), { locale, own: NO_OWN_SETTINGS });
    expect(messages.projectsFolderDefault).toBe(projectsFolderName(locale));
    expect(messages.tasksFolderDefault).toBe(projects.tasksFolder);
    expect(messages.columnsDefault).toBe(defaultColumns(locale).join(', '));
    expect(`Projects/${messages.taskTemplateDefault}.md`).toBe(generalTemplateDefault({ locale }, 'Projects'));
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultColumns, projectsFolderName } from '@/vault-index/projects';
import { generalTemplateDefault } from '@/authoring/projects';
import type { Language } from '@/shared/i18n/language';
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
  store = new SettingsStore({ save, apply: () => {} });
  store.load(null);
});

const group = (languageOfVault: Language = 'en') =>
  projectsGroup({
    store,
    messages: en,
    languageOfVault,
    folders: () => ['Travail', 'Travail/Projets réels'],
    notes: () => ['Task.md', 'Templates/Task.md', 'Travail/Idées.md'],
    deducedDateFormat: () => 'DD.MM.YYYY',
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
  it('show in grey what Kasten takes in the language of the vault, whichever the plugin speaks', () => {
    const placeholders = group('fr').items.flatMap(({ control }) =>
      'placeholder' in control ? [control.placeholder] : [],
    );
    expect(placeholders).toEqual(
      expect.arrayContaining(['Projets', 'Tâches', 'Modèle de tâche', 'À faire, En cours, Fait']),
    );
    expect(group('fr').heading).toBe(en.projects);
  });

  it('keep what is typed, and show it again', () => {
    expect(typeIn(en.projectsFolder, 'Travail/Projets réels'.normalize('NFD'))).toBeUndefined();
    expect(typeIn(en.tasksFolder, '/')).toBeUndefined();
    expect(typeIn(en.taskTemplate, 'Templates/Task.md')).toBeUndefined();
    expect(typeIn(en.templateMode, 'single')).toBeUndefined();
    expect(typeIn(en.columns, 'Open, In review ,Closed,')).toBeUndefined();
    expect(typeIn(en.timelineStart, 'begins')).toBeUndefined();
    expect(typeIn(en.dateFormat, ' D MMMM YYYY ')).toBeUndefined();
    const kept = {
      ...NO_OWN_SETTINGS,
      projectsFolder: 'Travail/Projets réels',
      tasksFolder: '/',
      taskTemplate: 'Templates/Task.md',
      templateMode: 'single',
      columns: ['Open', 'In review', 'Closed'],
      timelineStart: 'begins',
      dateFormat: 'D MMMM YYYY',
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
      dateFormat: 'DD-MM-YYYY',
    });
    for (const name of [en.projectsFolder, en.taskTemplate, en.columns, en.timelineEnd, en.dateFormat])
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
    [en.dateFormat, 'soon', en.notADayFormat('soon')],
    [en.dateFormat, 'MMMM YYYY', en.notADayFormat('MMMM YYYY')],
    [en.dateFormat, 'DD-MM-YYYY HH:mm', en.notADayFormat('DD-MM-YYYY HH:mm')],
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
  it('is the format read in the notes, for the dates', () => {
    const field = group().items.find(({ name }) => name === en.dateFormat);
    expect(field?.control).toMatchObject({ placeholder: 'DD.MM.YYYY' });
    expect(save).not.toHaveBeenCalled();
  });

  it.each(['fr', 'en'] as const)("is what Kasten takes, in Obsidian's language: %s", async (locale) => {
    const messages = settingsMessagesFor(locale);
    const { projects } = await readVaultSettings(() => Promise.resolve(null), { locale, own: NO_OWN_SETTINGS });
    expect(messages.projectsFolderDefault).toBe(projectsFolderName(locale));
    expect(messages.tasksFolderDefault).toBe(projects.tasksFolder);
    expect(messages.columnsDefault).toBe(defaultColumns(locale).join(', '));
    expect(`Projects/${messages.taskTemplateDefault}.md`).toBe(generalTemplateDefault({ locale }, 'Projects'));
  });
});

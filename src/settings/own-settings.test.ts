import { describe, expect, it } from 'vitest';
import { settingsMessagesFor } from './messages';
import { NO_OWN_SETTINGS, readOwnSettings } from './own-settings';

const en = settingsMessagesFor('en');
/** With what the settings tab says of each entry left out. */
function read(saved: unknown) {
  const { settings, refusals } = readOwnSettings(saved);
  return { settings, refused: refusals.map(({ place, setting }) => `${place}: ${setting.reasonIn(en)}`) };
}

describe('the settings kept in data.json', () => {
  it('are all empty the first time', () => {
    expect(read(null)).toEqual({ settings: NO_OWN_SETTINGS, refused: [] });
    expect(read({ taskTemplate: '', columns: [] })).toEqual({ settings: NO_OWN_SETTINGS, refused: [] });
  });

  it('are taken as they were saved, their folders written as the index writes them', () => {
    const saved = {
      drawers: [
        { folder: '/Work/', label: ' Work ' },
        { folder: 'Home', label: 'At home', key: 'H' },
      ],
      excludedFolders: ['Archive/2025'.normalize('NFD'), 'Privé'.normalize('NFD')],
      shelves: [
        { folder: 'To publish', label: 'Posts', dateFormat: 'DD-MM-YYYY' },
        { folder: 'Ideas', label: 'Ideas' },
      ],
      pinned: [{ folder: '/Work/Clients/', label: ' Clients ' }],
      tabs: { order: ['registers', 'plugin:from-a-later-version'], hidden: ['desk'] },
      language: 'fr',
      owner: ' Sam ',
      excludedPatterns: [' /**/Modèle.md '.normalize('NFD'), '!(Work)/*.md'],
    };
    expect(read(saved)).toEqual({
      settings: {
        ...NO_OWN_SETTINGS,
        drawers: [
          { folder: 'Work', label: 'Work' },
          { folder: 'Home', label: 'At home', key: 'H' },
        ],
        excludedFolders: ['Archive/2025', 'Privé'.normalize('NFC')],
        shelves: [
          { folder: 'To publish', label: 'Posts', dateFormat: 'DD-MM-YYYY' },
          { folder: 'Ideas', label: 'Ideas' },
        ],
        pinned: [{ folder: 'Work/Clients', label: 'Clients' }],
        tabs: { order: ['registers', 'plugin:from-a-later-version'], hidden: ['desk'] },
        language: 'fr',
        owner: 'Sam',
        excludedPatterns: ['**/Modèle.md'.normalize('NFC'), '!(Work)/*.md'],
      },
      refused: [],
    });
  });

  it.each([
    ['a list that is not one', { drawers: 'auto' }, `drawers: ${en.notAList}`],
    ['an entry that is not one', { shelves: ['Ideas'] }, `shelves, 1: ${en.notAnEntry}`],
    ['an entry without a folder', { drawers: [{ label: 'Work' }] }, `drawers, 1: ${en.noFolder}`],
    ['an empty folder', { excludedFolders: [' / '] }, `excludedFolders, 1: ${en.noFolder}`],
    [
      'a folder out of the vault',
      { excludedFolders: ['../Other'] },
      `excludedFolders, 1: ${en.notInVault('../Other')}`,
    ],
    ['a hidden folder', { drawers: [{ folder: '.git', label: 'Git' }] }, `drawers, 1: ${en.notInVault('.git')}`],
    ['a drawer without a name', { drawers: [{ folder: 'Work', label: '' }] }, `drawers, 1: ${en.noLabel}`],
    ['a pinned folder without a name', { pinned: [{ folder: 'Work' }] }, `pinned, 1: ${en.noLabel}`],
    ['a letter of two', { drawers: [{ folder: 'Work', label: 'Work', key: 'Wo' }] }, `drawers, 1: ${en.oneLetter}`],
    [
      'a date format that holds no date',
      { shelves: [{ folder: 'Ideas', label: 'Ideas', dateFormat: '[soon]' }] },
      `shelves, 1: ${en.notADateFormat('[soon]')}`,
    ],
    ['a capture folder out of the vault', { captureFolder: '../In' }, `captureFolder: ${en.notInVault('../In')}`],
    ['a hidden capture template', { captureTemplate: '.t.md' }, `captureTemplate: ${en.noSuchNote('.t.md')}`],
    ['a language it does not speak', { language: 'de' }, `language: ${en.notAChoice}`],
    ['patterns that are no list', { excludedPatterns: '**/_*.md' }, `excludedPatterns: ${en.notAList}`],
    ['an empty pattern', { excludedPatterns: [' '] }, `excludedPatterns, 1: ${en.noPattern}`],
    [
      'a pattern that would leave out all the others',
      { excludedPatterns: ['!Work/**'] },
      `excludedPatterns, 1: ${en.bringsBack('!Work/**')}`,
    ],
    ['tabs that are not laid out', { tabs: ['desk'] }, `tabs: ${en.notTheTabs}`],
    ['an order of tabs that is no list', { tabs: { order: 'desk' } }, `tabs.order: ${en.notAList}`],
    ['a hidden tab that is no name', { tabs: { hidden: [2] } }, `tabs.hidden, 1: ${en.notATab}`],
  ])('refuse %s, and say why', (_, saved, reason) => {
    expect(read(saved)).toEqual({
      settings: NO_OWN_SETTINGS,
      refused: [reason],
    });
  });

  it('keep the good entries beside a refused one', () => {
    const { settings, refused } = read({
      drawers: [
        { folder: 'Work', label: 'Work' },
        { folder: 'Work', label: 'Again' },
        { folder: 'Home', label: 'Work' },
      ],
      excludedFolders: ['Archive'],
      excludedPatterns: ['Log.md', '!Work/**', '*.draft.md'],
    });
    expect(settings.excludedPatterns).toEqual(['Log.md', '*.draft.md']);
    expect(settings.drawers).toEqual([{ folder: 'Work', label: 'Work' }]);
    expect(settings.excludedFolders).toEqual(['Archive']);
    expect(refused).toEqual([
      `drawers, 2: ${en.alreadyListed('Work')}`,
      `drawers, 3: ${en.labelTaken('Work')}`,
      `excludedPatterns, 2: ${en.bringsBack('!Work/**')}`,
    ]);
  });
});

describe('the settings of the projects kept in data.json', () => {
  it('are taken as they were saved, written as the index writes them', () => {
    const saved = {
      projectsFolder: '/Travail/Projets réels/'.normalize('NFD'),
      tasksFolder: ' Tâches ',
      taskTemplate: 'Templates/Task.md',
      templateMode: 'single',
      columns: [' To do ', 'Done'],
      timelineStart: 'begins',
      timelineEnd: 'due',
      dateFormat: ' DD-MM-YYYY ',
    };
    expect(read(saved)).toEqual({
      settings: {
        ...NO_OWN_SETTINGS,
        projectsFolder: 'Travail/Projets réels',
        tasksFolder: 'Tâches',
        taskTemplate: 'Templates/Task.md',
        templateMode: 'single',
        columns: ['To do', 'Done'],
        timelineStart: 'begins',
        timelineEnd: 'due',
        dateFormat: 'DD-MM-YYYY',
      },
      refused: [],
    });
  });

  it('say with a slash that the tasks go straight into the folder of their project', () => {
    expect(read({ tasksFolder: '/' }).settings.tasksFolder).toBe('/');
  });

  it('may swap the two dates of the timeline', () => {
    const { settings, refused } = read({ timelineStart: 'due', timelineEnd: 'start' });
    expect(settings).toMatchObject({ timelineStart: 'due', timelineEnd: 'start' });
    expect(refused).toEqual([]);
  });

  it.each([
    ['a folder out of the vault', { projectsFolder: '../Other' }, `projectsFolder: ${en.notInVault('../Other')}`],
    ['a hidden folder of tasks', { tasksFolder: '.tasks' }, `tasksFolder: ${en.notInVault('.tasks')}`],
    ['a template out of the vault', { taskTemplate: '../Task.md' }, `taskTemplate: ${en.noSuchNote('../Task.md')}`],
    ['a way to pick templates that does not exist', { templateMode: 'both' }, `templateMode: ${en.notAChoice}`],
    ['columns that are not a list', { columns: 'To do' }, `columns: ${en.notAList}`],
    ['a column named twice', { columns: ['To do', 'Done', 'To do'] }, `columns: ${en.columnTwice('To do')}`],
    ['too many columns', { columns: [...'ABCDEFGHIJK'] }, `columns: ${en.tooManyColumns(10)}`],
    ['a date that is no property', { timelineStart: 'a: b' }, `timelineStart: ${en.notAProperty('a: b')}`],
    ["a date Kasten's own property would take", { timelineEnd: 'status' }, `timelineEnd: ${en.notADate('status')}`],
    ['a format that writes no whole day', { dateFormat: 'MMMM' }, `dateFormat: ${en.notADayFormat('MMMM')}`],
    ['the same property for both dates', { timelineStart: 'due' }, `timelineStart, timelineEnd: ${en.sameDates}`],
  ])('refuse %s, say why, and keep the rest', (_, saved, reason) => {
    const { settings, refused } = read({ ...saved, excludedFolders: ['Archive'] });
    expect(settings).toEqual({ ...NO_OWN_SETTINGS, excludedFolders: ['Archive'] });
    expect(refused).toEqual([reason]);
  });
});

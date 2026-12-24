import { describe, expect, it } from 'vitest';
import { CORKBOARD, corkboardOn, drawerOn, pageFrom, pinnedOn, samePage, withoutPanel, type Page } from './pages';

describe('the page a tab was left on', () => {
  it.each<Page>([
    { page: 'desk' },
    { page: 'projects' },
    { page: 'registers' },
    { page: 'plugin', id: 'tracking' },
    { page: 'plugin', id: 'timetable' },
    { page: 'drawer', folder: '' },
    { page: 'drawer', folder: 'Projects/Exhibition' },
    { page: 'pinned', tab: 'Reading', folder: 'Reading' },
    { page: 'archivist' },
    { page: 'archivist', question: '' },
    { page: 'archivist', question: 'Which reads?' },
    { page: 'archivist', answer: 1782216000000 },
    { page: 'pinned', tab: 'Reading', folder: 'Reading/Later' },
    { page: 'corkboard', by: 'links', depth: 1 },
    { page: 'corkboard', centre: 'Knowledge/Memex.md', by: 'folders', depth: 2 },
    { page: 'corkboard', centre: 'Knowledge/Memex.md', by: 'links', depth: 'all' },
    { page: 'project', name: 'Exhibition', view: 'board' },
    { page: 'project', name: 'Exhibition', view: 'timeline' },
    { page: 'project', name: 'Exhibition', view: 'board', peek: 'Projects/Exhibition/Labels.md' },
  ])('is the one Obsidian saved: %j', (page) => {
    expect(pageFrom(JSON.parse(JSON.stringify(page)))).toEqual(page);
  });

  it.each([
    ...[{}, undefined, null, 'projects', { page: 'almanac' }],
    ...[{ page: 'project' }, { page: 'project', name: '' }],
    ...[{ page: 'pinned' }, { page: 'pinned', tab: '', folder: 'Reading' }],
  ])('is the desk for a tab of an earlier version, or of one to come: %j', (state) => {
    expect(pageFrom(state)).toEqual({ page: 'desk' });
  });

  it('is the board of a project whose view is not known', () => {
    const state = { page: 'project', name: 'Exhibition', view: 'calendar' };
    expect(pageFrom(state)).toEqual({ page: 'project', name: 'Exhibition', view: 'board' });
  });

  it.each([{}, { by: 'tags', depth: 0 }, { by: 3, depth: 'far' }, { depth: 1.5 }, { depth: null }])(
    'is the direct links of a note when how far the corkboard reaches is not known: %j',
    (reach) => {
      expect(pageFrom({ page: 'corkboard', centre: 'Memex.md', ...reach })).toEqual(corkboardOn('Memex.md'));
    },
  );

  it.each([null, 3, ''])('has no note in the middle of the corkboard when it is not one: %j', (centre) => {
    expect(pageFrom({ ...CORKBOARD, centre })).toEqual(CORKBOARD);
  });

  it.each([undefined, null, 3])('is the whole vault when the folder of the drawer is not one: %j', (folder) => {
    expect(pageFrom({ page: 'drawer', folder })).toEqual(drawerOn(''));
  });

  it.each([undefined, null, 3])("is a pinned tab's own folder when the one it shows is not one: %j", (folder) => {
    expect(pageFrom({ page: 'pinned', tab: 'Reading', folder })).toEqual(pinnedOn('Reading'));
  });

  it.each([null, 3, ''])('has no panel open when the note in it is not one: %j', (peek) => {
    const board: Page = { page: 'project', name: 'Exhibition', view: 'board' };
    expect(pageFrom({ ...board, peek })).toEqual(board);
  });
});

describe('two pages', () => {
  it('are the same when they show the same thing', () => {
    expect(samePage({ page: 'desk' }, { page: 'desk' })).toBe(true);
    expect(samePage({ page: 'desk' }, { page: 'projects' })).toBe(false);
    const board: Page = { page: 'project', name: 'Exhibition', view: 'board' };
    expect(samePage(board, { view: 'board', name: 'Exhibition', page: 'project' })).toBe(true);
    expect(samePage(board, { ...board, name: 'Reading list' })).toBe(false);
    expect(samePage(board, { ...board, view: 'timeline' })).toBe(false);
    expect(samePage(board, { ...board, peek: 'Projects/Exhibition/Labels.md' })).toBe(false);
  });

  it('are the same drawer when they are open on the same folder', () => {
    expect(samePage(drawerOn('Projects'), { folder: 'Projects', page: 'drawer' })).toBe(true);
    expect(samePage(drawerOn('Projects'), drawerOn('Projects/Exhibition'))).toBe(false);
  });

  it('are the same pinned tab when it is the same one, open on the same folder', () => {
    const later = pinnedOn('Reading', 'Reading/Later');
    expect(samePage(later, { folder: 'Reading/Later', tab: 'Reading', page: 'pinned' })).toBe(true);
    expect(samePage(later, pinnedOn('Reading'))).toBe(false);
    expect(samePage(later, pinnedOn('Reading/Later'))).toBe(false);
    expect(samePage(later, drawerOn('Reading/Later'))).toBe(false);
  });

  it('are the same corkboard when they have the same centre, the same mode and the same reach', () => {
    const board = corkboardOn('Memex.md');
    expect(samePage(board, { depth: 1, by: 'links', centre: 'Memex.md', page: 'corkboard' })).toBe(true);
    expect(samePage(board, CORKBOARD)).toBe(false);
    expect(samePage(board, corkboardOn('Mundaneum.md'))).toBe(false);
    expect(samePage(board, { ...board, by: 'folders' })).toBe(false);
    expect(samePage(board, { ...board, depth: 'all' })).toBe(false);
    expect(samePage(board, { page: 'desk' })).toBe(false);
  });
});

it('a page without its panel is the board or the timeline beside it', () => {
  const board: Page = { page: 'project', name: 'Exhibition', view: 'timeline' };
  expect(withoutPanel({ ...board, peek: 'Projects/Exhibition/Labels.md' })).toEqual(board);
  expect(withoutPanel({ page: 'desk' })).toEqual({ page: 'desk' });
});

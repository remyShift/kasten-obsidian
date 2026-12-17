import { describe, expect, it } from 'vitest';
import { pageFrom, samePage, type Page } from './pages';

describe('the page a tab was left on', () => {
  it.each<Page>([
    { page: 'desk' },
    { page: 'projects' },
    { page: 'project', name: 'Exhibition', view: 'board' },
    { page: 'project', name: 'Exhibition', view: 'timeline' },
  ])('is the one Obsidian saved: %j', (page) => {
    expect(pageFrom(JSON.parse(JSON.stringify(page)))).toEqual(page);
  });

  it.each([{}, undefined, null, 'projects', { page: 'corkboard' }, { page: 'project' }, { page: 'project', name: '' }])(
    'is the desk for a tab of an earlier version, or of one to come: %j',
    (state) => {
      expect(pageFrom(state)).toEqual({ page: 'desk' });
    },
  );

  it('is the board of a project whose view is not known', () => {
    const state = { page: 'project', name: 'Exhibition', view: 'calendar' };
    expect(pageFrom(state)).toEqual({ page: 'project', name: 'Exhibition', view: 'board' });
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
  });
});

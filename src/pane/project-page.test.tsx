// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent, within } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Language } from '@/shared/i18n/language';
import { BATCH_DELAY_MS, type LiveIndex } from '../live-index/live-index';
import type { FakeVault } from '../testing/fake-vault';
import { liveVault } from '../testing/live-vault';
import { paneMessagesFor } from './messages';
import { mountPane, type MountedPane } from './mount-pane';
import { PROJECTS, type Page, type ProjectPlace } from './pages';

const NOTES = {
  'Projects/Show/Show.md': '---\ncolumns: [To do, Done]\n---\n',
  'Projects/Show/Labels.md': '---\nstatus: To do\nstart: 2026-12-14\ndue: 2026-12-18\n---\n',
  'Projects/Show/Lenders.md': '---\nstatus: Done\n---\n',
  'Projects/Show/Papers.md': '',
  'Projects/Task template.md': '---\nstatus:\n---\n',
};
const LABELS = 'Projects/Show/Labels.md';
const BOARD: ProjectPlace = { page: 'project', name: 'Show', view: 'board' };

let files: FakeVault;
let liveIndex: LiveIndex;
let host: HTMLElement;
let pane: MountedPane;
const openNote = vi.fn();
const openPage = vi.fn<(page: Page, event: MouseEvent | null) => void>();

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers({ now: new Date('2026-12-17T12:00'), toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  // jsdom lays nothing out: the timeline brings today into view, and waits for a width it never gets.
  Element.prototype.scrollTo = () => {};
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  openNote.mockReset();
  openPage.mockReset();
});

afterEach(() => {
  act(() => pane.unmount());
  host.remove();
  liveIndex.close();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function opened(page: Page = BOARD, language: Language = 'en') {
  const live = await liveVault(NOTES);
  ({ files, liveIndex } = live);
  host = document.body.appendChild(document.createElement('div'));
  const hasFile = (path: string) => files.files().includes(path);
  const links = { openNote, openPage, openTodaysDaily: () => Promise.resolve() };
  pane = mountPane(host, { css: '', language, hasFile, ...live.projects, ...links });
  await show(page);
}

const show = (page: Page) => act(async () => pane.show(page));

function drawn() {
  const page = host.shadowRoot?.querySelector<HTMLElement>('.kasten-page');
  if (!page) throw new Error('The pane drew nothing');
  return within(page);
}

const column = (name: string) => within(drawn().getByRole('region', { name: new RegExp(`^${name},`) }));
const cardsIn = (name: string) =>
  column(name)
    .queryAllByRole('article')
    .map((card) => card.getAttribute('aria-label'));
const settled = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(BATCH_DELAY_MS);
    await liveIndex.idle();
  });

/** A step at a time, as a hand does: each is drawn before the next. */
async function moveCard(title: string, to: string) {
  await act(async () => void fireEvent.dragStart(drawn().getByRole('article', { name: title })));
  await act(async () => void fireEvent.drop(drawn().getByRole('region', { name: new RegExp(`^${to},`) })));
}

describe("a project's board", () => {
  it('has its columns and their cards, and follows the vault', async () => {
    await opened();
    expect(drawn().getByRole('heading', { name: 'Show' })).toBeTruthy();
    expect([cardsIn('To do'), cardsIn('Done')]).toEqual([['Labels'], ['Lenders']]);
    files.write('Projects/Show/Posters.md', '---\nstatus: To do\n---\n');
    await settled();
    expect(cardsIn('To do')).toEqual(['Labels', 'Posters']);
  });

  it('opens the note of a card, until the panel is drawn here', async () => {
    await opened();
    fireEvent.click(drawn().getByRole('link', { name: 'Details of Labels' }), { metaKey: true });
    expect(openNote).toHaveBeenCalledExactlyOnceWith(LABELS, expect.objectContaining({ metaKey: true }));
  });

  it('leads to the list of the projects and to its timeline', async () => {
    await opened();
    fireEvent.click(drawn().getByRole('link', { name: /All projects/ }));
    expect(openPage).toHaveBeenLastCalledWith(PROJECTS, expect.anything());
    fireEvent.click(drawn().getByRole('link', { name: 'Timeline' }));
    expect(openPage).toHaveBeenLastCalledWith({ ...BOARD, view: 'timeline' }, expect.anything());
  });

  it('says its project is gone once it is, with the way back to the others', async () => {
    await opened();
    for (const path of files.files().filter((file) => file.startsWith('Projects/Show/'))) files.delete(path);
    await settled();
    expect(drawn().getByRole('alert').textContent).toBe(paneMessagesFor('en').missingProject);
    expect(drawn().getByRole('link', { name: /All projects/ })).toBeTruthy();
    expect(drawn().queryByRole('region', { name: /^To do,/ })).toBeNull();
  });
});

describe('a card moved', () => {
  it('is written, and goes to its column', async () => {
    await opened();
    await moveCard('Labels', 'Done');
    expect(files.contents[LABELS]).toBe(
      '---\nstatus: Done\nstart: 2026-12-14\ndue: 2026-12-18\nhistory:\n  - 2026-12-17 Done\n---\n',
    );
    expect([cardsIn('To do'), cardsIn('Done')]).toEqual([[], ['Labels', 'Lenders']]);
  });

  it('never goes back while the board is worked out again, and is held until then', async () => {
    await opened();
    const held = () => drawn().getByRole('article', { name: 'Labels' }).closest('li')?.hasAttribute('data-pending');
    let readTemplate = () => {};
    const read = files.read.bind(files);
    vi.spyOn(files, 'read').mockImplementation(async (path) => {
      if (path === 'Projects/Task template.md') await new Promise<void>((answer) => (readTemplate = answer));
      return read(path);
    });
    await moveCard('Labels', 'Done');
    expect(files.contents[LABELS]).toContain('status: Done');
    expect([cardsIn('To do'), held()]).toEqual([[], true]);
    await act(async () => readTemplate());
    expect([cardsIn('Done'), held()]).toEqual([['Labels', 'Lenders'], false]);
  });

  it('goes where its note says when it changed meanwhile, and the board says why', async () => {
    await opened();
    const changed = '---\nstatus: Waiting\n---\n';
    files.write(LABELS, changed);
    await moveCard('Labels', 'Done');
    expect(files.contents[LABELS]).toBe(changed);
    expect(cardsIn('Waiting')).toEqual(['Labels']);
    expect(drawn().getByRole('alert').textContent).toMatch(/moved in Obsidian meanwhile/);
  });
});

describe('a task created from a column', () => {
  const nameOne = async (title: string) => {
    await act(async () => void fireEvent.click(column('To do').getByRole('button', { name: '+ task' })));
    await act(async () => void fireEvent.change(column('To do').getByRole('textbox'), { target: { value: title } }));
    await act(async () => void fireEvent.click(column('To do').getByRole('button', { name: 'Add' })));
  };

  it('has its card there, and the form closes', async () => {
    await opened();
    await nameOne('Posters');
    expect(cardsIn('To do')).toEqual(['Labels', 'Posters']);
    expect(column('To do').queryByRole('textbox')).toBeNull();
  });

  it('is refused under a name already taken, with the reason', async () => {
    await opened();
    const before = files.contents;
    await nameOne('labels');
    expect(column('To do').getByRole('alert').textContent).toBe('A card already goes by that name in this project.');
    expect(files.contents).toEqual(before);
  });
});

describe("a project's timeline", () => {
  it('has a bar for each dated task, which opens its note, and lists the others apart', async () => {
    await opened({ ...BOARD, view: 'timeline' });
    const chart = within(drawn().getByRole('region', { name: 'Timeline of the Show project' }));
    fireEvent.click(chart.getByRole('link', { name: /^Labels/ }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith(LABELS, expect.anything());
    expect(chart.getByRole('link', { name: /Lenders/ })).toBeTruthy();
  });
});

describe("a project's page in French", () => {
  it('speaks it', async () => {
    await opened(BOARD, 'fr');
    expect(drawn().getByRole('link', { name: 'Frise' })).toBeTruthy();
    await show({ ...BOARD, name: 'Absent' });
    expect(drawn().getByRole('alert').textContent).toBe(paneMessagesFor('fr').missingProject);
  });
});

// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent, within } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Language } from '@/shared/i18n/language';
import { BATCH_DELAY_MS, type LiveIndex } from '../live-index/live-index';
import type { FakeVault } from '../testing/fake-vault';
import { layNothingOut } from '../testing/layout';
import { NO_OWN_SETTINGS } from '../settings/own-settings';
import { noGit } from '../testing/no-git';
import { archivistOf } from '../testing/archivist';
import { liveVault } from '../testing/live-vault';
import type { OwnSettings } from '../settings/own-settings';
import { NO_TEXTS } from '../testing/no-texts';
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
const openSettings = vi.fn<() => void>();
const dialogClosed = vi.fn<() => void>();
const followDialog = vi.fn(() => dialogClosed);

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers({ now: new Date('2026-12-17T12:00'), toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  layNothingOut();
  openNote.mockReset();
  openPage.mockReset();
  openSettings.mockReset();
  dialogClosed.mockReset();
  followDialog.mockClear();
});

afterEach(() => {
  act(() => pane.unmount());
  host.remove();
  liveIndex.close();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

interface OpenedVault {
  notes?: Record<string, string>;
  own?: Partial<OwnSettings>;
}

async function opened(page: Page = BOARD, language: Language = 'en', { notes = {}, own = {} }: OpenedVault = {}) {
  const live = await liveVault({ ...NOTES, ...notes }, { own });
  ({ files, liveIndex } = live);
  host = document.body.appendChild(document.createElement('div'));
  const hasFile = (path: string) => files.files().includes(path);
  const links = { openNote, openPage, openSettings };
  const asked = { hasFile, followDialog, openTodaysDaily: () => Promise.resolve() };
  const ofThePanel = {
    texts: NO_TEXTS,
    askToDelete: () => Promise.resolve(false),
    followPanel: () => () => {},
  };
  pane = mountPane(host, {
    css: '',
    language,
    ...asked,
    ...live.projects,
    ...links,
    archivist: archivistOf(live.projects),
    keepPage: () => {},
    gitHistory: noGit(),
    ownSettings: () => NO_OWN_SETTINGS,
    ...ofThePanel,
  });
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

  it('opens a card in its panel, with the keys held down', async () => {
    await opened();
    fireEvent.click(drawn().getByRole('link', { name: 'Details of Labels' }), { metaKey: true });
    const page = { ...BOARD, peek: LABELS };
    expect(openPage).toHaveBeenCalledExactlyOnceWith(page, expect.objectContaining({ metaKey: true }));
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
  it('has a bar for each dated task, which opens its panel, and lists the others apart', async () => {
    await opened({ ...BOARD, view: 'timeline' });
    const chart = within(drawn().getByRole('region', { name: 'Timeline of the Show project' }));
    fireEvent.click(chart.getByRole('link', { name: /^Labels/ }));
    expect(openPage).toHaveBeenCalledExactlyOnceWith({ ...BOARD, view: 'timeline', peek: LABELS }, expect.anything());
    expect(chart.getByRole('link', { name: /Lenders/ })).toBeTruthy();
  });

  const TIMELINE: ProjectPlace = { ...BOARD, view: 'timeline' };
  const DAY_FIRST = {
    'Projects/Show/Hang.md': '---\nstatus: To do\nstart: 15-12-2026\ndue: 04-01-2027\n---\n',
    'Projects/Show/Paint.md': '---\nstatus: To do\nstart: 05-12-2026\ndue: 20-12-2026\n---\n',
  };
  const bar = (name: string) => drawn().queryByRole('link', { name });

  it('reads the dates in the format the notes show, and those of Obsidian too', async () => {
    await opened(TIMELINE, 'en', { notes: DAY_FIRST });
    expect(bar('Hang, December 15 to January 4')).toBeTruthy();
    expect(bar('Paint, December 5 to December 20')).toBeTruthy();
    expect(bar('Labels, December 14 to December 18')).toBeTruthy();
  });

  it('reads them in the format chosen in the settings, whatever the notes show', async () => {
    const notes = { ...DAY_FIRST, 'Projects/Show/Pack.md': '---\nstatus: To do\nstart: 12/05/2026\n---\n' };
    await opened(TIMELINE, 'en', { notes, own: { dateFormat: 'MM/DD/YYYY' } });
    expect(bar('Pack, on December 5')).toBeTruthy();
    expect(bar('Hang, December 15 to January 4')).toBeNull();
  });
});

describe("a project's header", () => {
  const press = (name: string | RegExp) => act(async () => void fireEvent.click(drawn().getByRole('button', { name })));

  it("creates the project's Bases file, which the index does not hold, and then leads to it", async () => {
    await opened();
    await press('Create the Obsidian view');
    expect(drawn().queryByRole('button', { name: 'Create the Obsidian view' })).toBeNull();
    fireEvent.click(drawn().getByRole('link', { name: /^Obsidian view/ }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Projects/Show/Show.base', expect.anything());
  });

  it("creates the project's template, and then leads to it", async () => {
    await opened();
    await press('Create a template for this project');
    fireEvent.click(drawn().getByRole('link', { name: 'Task template - Show' }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Projects/Task template - Show.md', expect.anything());
  });

  it('creates the general template of a vault without one', async () => {
    await opened();
    files.delete('Projects/Task template.md');
    await settled();
    await press('Create “Task template” in Projects');
    expect(drawn().getByRole('link', { name: 'Task template' })).toBeTruthy();
  });

  it("leads to the plugin's settings", async () => {
    await opened();
    expect(fireEvent.click(drawn().getByRole('link', { name: 'change' }))).toBe(false);
    expect(openSettings).toHaveBeenCalledOnce();
    expect(openNote).not.toHaveBeenCalled();
    expect(openPage).not.toHaveBeenCalled();
  });
});

describe('the dialog of the columns', () => {
  // jsdom has no modal dialog.
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function close() {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });

  const openDialog = async () => {
    await act(async () => void fireEvent.click(drawn().getByRole('button', { name: 'Columns' })));
    return within(drawn().getByRole('dialog'));
  };
  const rename = (dialog: Awaited<ReturnType<typeof openDialog>>, name: string) =>
    act(
      async () => void fireEvent.change(dialog.getByRole('textbox', { name: 'Column 2' }), { target: { value: name } }),
    );
  const save = (dialog: Awaited<ReturnType<typeof openDialog>>) =>
    act(async () => void fireEvent.click(dialog.getByRole('button', { name: 'Save' })));

  it("writes them in the project's note, and closes on the new board", async () => {
    await opened();
    const dialog = await openDialog();
    expect(followDialog).toHaveBeenCalledOnce();
    expect(dialogClosed).not.toHaveBeenCalled();
    await rename(dialog, 'Closed');
    await save(dialog);
    expect(files.contents['Projects/Show/Show.md']).toBe('---\ncolumns:\n  - To do\n  - Closed\n---\n');
    expect(drawn().queryByRole('dialog')).toBeNull();
    expect(dialogClosed).toHaveBeenCalledOnce();
    expect(drawn().getByRole('region', { name: 'Closed, 0 cards' })).toBeTruthy();
  });

  it('stays open when they changed meanwhile, says so, and can be saved over what the board now shows', async () => {
    await opened();
    const dialog = await openDialog();
    files.write('Projects/Show/Show.md', '---\ncolumns: [To do, Mine]\n---\n');
    await rename(dialog, 'Closed');
    await save(dialog);
    expect(dialog.getByRole('alert').textContent).toMatch(/changed in Obsidian meanwhile/);
    expect(files.contents['Projects/Show/Show.md']).toBe('---\ncolumns: [To do, Mine]\n---\n');
    expect(drawn().getByRole('region', { name: 'Mine, 0 cards' })).toBeTruthy();
    await save(dialog);
    expect(files.contents['Projects/Show/Show.md']).toBe('---\ncolumns:\n  - To do\n  - Closed\n---\n');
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

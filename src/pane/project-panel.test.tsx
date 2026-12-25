// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent, within } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BATCH_DELAY_MS, type LiveIndex } from '../live-index/live-index';
import type { FakeVault } from '../testing/fake-vault';
import { layNothingOut } from '../testing/layout';
import { NO_OWN_SETTINGS } from '../settings/own-settings';
import { archivistOf, filingIn } from '../testing/archivist';
import { noGit } from '../testing/no-git';
import { liveVault } from '../testing/live-vault';
import { mountPane, type MountedPane } from './mount-pane';
import type { TextDrawer } from './note-text';
import type { Page, ProjectPlace } from './pages';
import { TabPanel } from './tab-panel';

const LABELS = 'Projects/Show/Labels.md';
const PLAN = 'Projects/Show/Plan.md';
const LINK = '<a class="internal-link" data-href="Lenders" href="Lenders" target="_blank">the lenders</a>';
const NOTES = {
  'Projects/Show/Show.md': '---\ncolumns: [To do, Done]\n---\n',
  [LABELS]: `---\nstatus: To do\nowner: Ada\n---\n<p>Ask ${LINK}.</p>`,
  'Projects/Show/Lenders.md': '---\nstatus: Done\n---\n',
  'Projects/Show/Print.md': '---\nstatus: To do\nparent: "[[Lenders]]"\n---\n<p>In two sizes.</p>',
  [PLAN]: '---\nroom: B2\n---\n<p>Three tables.</p>',
};
const BOARD: ProjectPlace = { page: 'project', name: 'Show', view: 'board' };
const PEEKED: ProjectPlace = { ...BOARD, peek: LABELS };

let files: FakeVault;
let liveIndex: LiveIndex;
let host: HTMLElement;
let pane: MountedPane;
let texts: ReturnType<typeof drawnTexts>;
let panel: TabPanel;
const askToLeave = vi.fn<() => Promise<boolean>>();
const askToDelete = vi.fn<(path: string) => Promise<boolean>>();
const openNote = vi.fn();
const visited: Page[] = [];

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers({ now: new Date('2026-12-17T12:00'), toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  layNothingOut();
  // CodeMirror asks the browser how it breaks a line, which jsdom does not know.
  Object.assign(document, { execCommand: () => false });
  openNote.mockReset();
  askToLeave.mockReset().mockResolvedValue(false);
  askToDelete.mockReset().mockImplementation((path) => {
    files.delete(path);
    return Promise.resolve(true);
  });
  visited.length = 0;
});

afterEach(() => {
  act(() => pane.unmount());
  host.remove();
  liveIndex.close();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** The pane in a tab, which goes to the pages it is asked for as the view does. */
async function opened(page: Page, notes: Record<string, string> = {}) {
  const live = await liveVault({ ...NOTES, ...notes });
  ({ files, liveIndex } = live);
  host = document.body.appendChild(document.createElement('div'));
  texts = drawnTexts({ Lenders: 'Projects/Show/Lenders.md' });
  panel = new TabPanel(askToLeave);
  pane = mountPane(host, {
    css: '',
    language: 'en',
    ...live.projects,
    archivist: archivistOf(live.projects),
    fileCard: filingIn(live.projects),
    keepPage: () => {},
    gitHistory: noGit(),
    openLink: () => {},
    ownSettings: () => NO_OWN_SETTINGS,
    texts,
    askToDelete,
    hasFile: (path) => files.files().includes(path),
    followDialog: () => () => {},
    followPanel: panel.follow,
    openNote,
    openPage: (next) => {
      visited.push(next);
      pane.show(next);
    },
    openSettings: () => {},
    openTodaysDaily: () => Promise.resolve(),
  });
  await act(async () => pane.show(page));
}

function drawn() {
  const page = host.shadowRoot?.querySelector<HTMLElement>('.kasten-page');
  if (!page) throw new Error('The pane drew nothing');
  return within(page);
}

const panelOf = (title: string) => within(drawn().getByRole('complementary', { name: new RegExp(title) }));
const isOpen = () => drawn().queryByRole('complementary') !== null;
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const choose = (status: string) =>
  act(
    async () =>
      void fireEvent.change(panelOf('Labels').getByRole('combobox', { name: 'Status' }), { target: { value: status } }),
  );
const status = () => panelOf('Labels').getByRole<HTMLSelectElement>('combobox', { name: 'Status' }).value;
const save = () => click(panelOf('Labels').getByRole('button', { name: 'Save' }));
const settled = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(BATCH_DELAY_MS);
    await liveIndex.idle();
  });

const MATH_CSS = 'mjx-mfrac { display: inline-block }';

const boxDrawn = (_: string, mark: string, text: string) =>
  `<li data-task="${mark.trim()}"><input type="checkbox" class="task-list-item-checkbox" ${mark === ' ' ? '' : 'checked'}>${text}</li>`;

/** Obsidian's side of a note's text: the tests write it as the HTML Obsidian would draw, but for its checkboxes. */
function drawnTexts(linked: Record<string, string>): TextDrawer & { closed: string[] } {
  const closed: string[] = [];
  return {
    closed,
    draw: ({ markdown }) => {
      const element = document.createElement('div');
      element.innerHTML = markdown.replaceAll(/^- \[(.)\] (.*)$/gm, boxDrawn);
      const mathCss = () => Promise.resolve(element.querySelector('mjx-container') ? MATH_CSS : '');
      return { element, mathCss, close: () => void closed.push(markdown) };
    },
    linkedNote: (link) => linked[link] ?? null,
    linesOfBoxes: (path) =>
      Promise.resolve(
        (files.contents[path] ?? '').split('\n').flatMap((text, line) => (/^- \[.\]/.test(text) ? [line] : [])),
      ),
  };
}

describe('the panel of a task', () => {
  it('opens beside the board, which closing it leaves alone', async () => {
    await opened(BOARD);
    await click(drawn().getByRole('link', { name: 'Details of Labels' }));
    expect(panelOf('Labels').getByRole('heading', { name: 'Labels' })).toBeTruthy();
    expect(drawn().getByRole('region', { name: /^To do,/ })).toBeTruthy();
    await click(panelOf('Labels').getByRole('link', { name: 'Close the panel' }));
    expect(isOpen()).toBe(false);
    expect(visited).toEqual([PEEKED, BOARD]);
  });

  it('opens beside the timeline too, where the tab was left', async () => {
    await opened({ ...PEEKED, view: 'timeline' });
    expect(panelOf('Labels')).toBeTruthy();
    expect(drawn().getByRole('region', { name: 'Timeline of the Show project' })).toBeTruthy();
  });

  it('leaves the page as far down as it was', async () => {
    await opened(BOARD);
    const scroller = host.shadowRoot?.querySelector('.kasten-scroll');
    if (!scroller) throw new Error('Nothing scrolls');
    scroller.scrollTop = 300;
    await click(drawn().getByRole('link', { name: 'Details of Labels' }));
    expect(scroller.scrollTop).toBe(300);
    await act(async () => pane.show({ ...BOARD, view: 'timeline' }));
    expect(scroller.scrollTop).toBe(0);
  });

  it('is not there for a note the project no longer has, whose board is shown alone', async () => {
    await opened({ ...BOARD, peek: 'Projects/Show/Gone.md' });
    expect(isOpen()).toBe(false);
    expect(drawn().getByRole('region', { name: /^To do,/ })).toBeTruthy();
    await act(async () => pane.show(PEEKED));
    files.delete(LABELS);
    await settled();
    expect(isOpen()).toBe(false);
  });

  it('edits its text in place, as it is written in the note', async () => {
    await opened(PEEKED);
    await click(panelOf('Labels').getByRole('button', { name: 'Edit the content' }));
    const roots = [...(host.shadowRoot?.querySelectorAll('*') ?? [])].flatMap(({ shadowRoot }) => shadowRoot ?? []);
    const editor = roots[0]?.querySelector('[role=textbox]');
    expect(editor?.getAttribute('aria-label')).toBe('The content as markdown');
    expect(editor?.textContent).toBe(NOTES[LABELS].split('---\n')[2]);
    expect(openNote).not.toHaveBeenCalled();
  });
});

describe('the checkboxes of the text', () => {
  const TASKS = '---\nstatus: To do\n---\n- [ ] Print\n- [x] Cut\n- [/] Fold\n';
  const box = (name: string) => panelOf('Labels').getByRole<HTMLInputElement>('checkbox', { name });

  it('are ticked in the note, and the text is drawn again with the focus where it was', async () => {
    await opened(PEEKED, { [LABELS]: TASKS });
    box('Print').focus();
    await click(box('Print'));
    expect(files.contents[LABELS]).toBe(TASKS.replace('[ ] Print', '[x] Print'));
    expect(box('Print').checked).toBe(true);
    expect(host.shadowRoot?.activeElement).toBe(box('Print'));
    await click(box('Cut'));
    expect(files.contents[LABELS]).toBe(TASKS.replace('[ ] Print', '[x] Print').replace('[x] Cut', '[ ] Cut'));
  });

  it('are all ticked when clicked one right after the other', async () => {
    await opened(PEEKED, { [LABELS]: TASKS });
    await act(async () => {
      fireEvent.click(box('Print'));
      fireEvent.click(box('Cut'));
    });
    expect(files.contents[LABELS]).toBe(TASKS.replace('[ ] Print', '[x] Print').replace('[x] Cut', '[ ] Cut'));
    expect([box('Print').checked, box('Cut').checked]).toEqual([true, false]);
    expect(panelOf('Labels').queryByRole('alert')).toBeNull();
  });

  it('are ticked at the first click once the note went back to a text the panel had changed', async () => {
    await opened(PEEKED, { [LABELS]: TASKS });
    await click(box('Print'));
    files.write(LABELS, TASKS);
    await settled();
    expect(box('Print').checked).toBe(false);
    await click(box('Cut'));
    expect(files.contents[LABELS]).toBe(TASKS.replace('[x] Cut', '[ ] Cut'));
    expect(panelOf('Labels').queryByRole('alert')).toBeNull();
  });

  it('are left alone when they hold a mark of another plugin', async () => {
    await opened(PEEKED, { [LABELS]: TASKS });
    const [, , fold] = panelOf('Labels').getAllByRole<HTMLInputElement>('checkbox');
    expect(fold?.disabled).toBe(true);
  });

  it('are ticked beside those another plugin draws in a block of code, which are only read', async () => {
    const query = `<div class="block-language-dataview"><ul>${boxDrawn('', ' ', 'Elsewhere')}</ul></div>\n`;
    await opened(PEEKED, { [LABELS]: TASKS.replace('- [ ] Print', `${query}- [ ] Print`) });
    expect(panelOf('Labels').getAllByRole<HTMLInputElement>('checkbox')[0]?.disabled).toBe(true);
    await click(box('Print'));
    expect(files.contents[LABELS]).toContain('- [x] Print');
    expect(panelOf('Labels').queryByRole('alert')).toBeNull();
  });

  it('are left as they are when a field another plugin draws in the text changes', async () => {
    const field = '<input type="text" aria-label="Rating">';
    await opened(PEEKED, { [LABELS]: `${TASKS}${field}\n` });
    await act(
      async () => void fireEvent.change(panelOf('Labels').getByLabelText('Rating'), { target: { value: '4' } }),
    );
    expect([box('Print').checked, box('Cut').checked]).toEqual([false, true]);
    expect(panelOf('Labels').queryByRole('alert')).toBeNull();
  });

  it('go back to what the note has when it changed meanwhile, and the panel says so', async () => {
    await opened(PEEKED, { [LABELS]: TASKS });
    const changed = TASKS.replace('- [ ] Print', '- [ ] Buy paper\n- [ ] Print');
    files.write(LABELS, changed);
    await click(box('Print'));
    expect(files.contents[LABELS]).toBe(changed);
    expect(panelOf('Labels').getByRole('alert').textContent).toContain('nothing was ticked');
    expect(box('Print').checked).toBe(false);
  });
});

describe('the panel of a note of the project', () => {
  it('shows its properties, only to be read, and its text, which can be edited', async () => {
    await opened({ ...BOARD, peek: PLAN });
    const plan = panelOf('Plan');
    expect(plan.getByText('B2')).toBeTruthy();
    expect(plan.getByText('Three tables.')).toBeTruthy();
    expect(plan.queryByRole('textbox')).toBeNull();
    expect(plan.getByRole('button', { name: 'Edit the content' })).toBeTruthy();
    expect(plan.queryByRole('button', { name: 'Delete the task' })).toBeNull();
  });
});

describe('properties saved from the panel', () => {
  it('are written alone, and the board follows', async () => {
    await opened(PEEKED);
    await choose('Done');
    await save();
    expect(files.contents[LABELS]).toBe(
      NOTES[LABELS].replace('status: To do\nowner: Ada\n', 'status: Done\nowner: Ada\nhistory:\n  - 2026-12-17 Done\n'),
    );
    expect(drawn().getByRole('region', { name: 'Done, 2 cards' })).toBeTruthy();
    expect(await panel.mayLeave()).toBe(true);
  });

  it('are refused when they changed meanwhile, and show what they are now', async () => {
    await opened(PEEKED);
    await choose('Done');
    const changed = NOTES[LABELS].replace('To do', 'Waiting');
    files.write(LABELS, changed);
    await save();
    expect(files.contents[LABELS]).toBe(changed);
    expect(panelOf('Labels').getByRole('alert').textContent).toMatch(/changed/i);
    expect(status()).toBe('Waiting');
  });

  it('follow the note while nothing is being changed, and wait for a save otherwise', async () => {
    await opened(PEEKED);
    files.write(LABELS, NOTES[LABELS].replace('To do', 'Done'));
    await settled();
    expect(status()).toBe('Done');
    await choose('To do');
    files.write(LABELS, NOTES[LABELS].replace('To do', 'Waiting'));
    await settled();
    expect(status()).toBe('To do');
  });

  it('are saved by the key of the tab when the focus is in the panel, and not from elsewhere', async () => {
    await opened(PEEKED);
    await choose('Done');
    expect(panel.save()).toBe(false);
    panelOf('Labels').getByRole('combobox', { name: 'Status' }).focus();
    await act(async () => void expect(panel.save()).toBe(true));
    expect(files.contents[LABELS]).toContain('status: Done');
  });
});

describe('a date in the panel', () => {
  const type = (name: string, value: string) =>
    act(async () => void fireEvent.change(panelOf('Labels').getByLabelText(name), { target: { value } }));
  const field = (name: string) => panelOf('Labels').getByLabelText<HTMLInputElement>(name);
  const addDate = async (name: string) => {
    await type('Name', name);
    await type('Type', 'date');
    await click(panelOf('Labels').getByRole('button', { name: 'Add', hidden: true }));
  };

  it('keeps the format it had once changed, and a new one takes the format of the vault', async () => {
    await opened(PEEKED, {
      [LABELS]: '---\nstatus: To do\nstart: 2026-12-14\ndue: 18-12-2026\n---\n',
      'Projects/Show/Hang.md': '---\nstatus: To do\ndue: 24-12-2026\n---\n',
      'Projects/Show/Pack.md': '---\nstatus: To do\ndue: 28-12-2026\n---\n',
    });
    expect([field('start').value, field('due').value]).toEqual(['2026-12-14', '2026-12-18']);
    await type('start', '2026-12-15');
    await type('due', '2026-12-21');
    await addDate('seen');
    await type('seen', '2026-12-17');
    await save();
    expect(files.contents[LABELS]).toBe(
      '---\nstatus: To do\nstart: 2026-12-15\ndue: 21-12-2026\nseen: 17-12-2026\n---\n',
    );
  });
});

describe('Escape', () => {
  it('closes the panel, but not from one of its fields', async () => {
    await opened(PEEKED);
    const field = panelOf('Labels').getByRole('combobox', { name: 'Status' });
    field.focus();
    expect(panel.close()).toBe(false);
    field.blur();
    await act(async () => void expect(panel.close()).toBe(true));
    expect(isOpen()).toBe(false);
  });
});

describe('changes not saved yet', () => {
  it('are known to the tab until they are put back', async () => {
    await opened(PEEKED);
    await choose('Done');
    expect(await panel.mayLeave()).toBe(false);
    expect(askToLeave).toHaveBeenCalledOnce();
    await choose('To do');
    expect(await panel.mayLeave()).toBe(true);
  });
});

describe('a sub-task added from the panel', () => {
  it('has its note under its parent, and the panel stays', async () => {
    await opened(PEEKED);
    await click(panelOf('Labels').getByRole('button', { name: '+ sub-task' }));
    const title = panelOf('Labels').getByRole('textbox', { name: 'Sub-task title' });
    await act(async () => void fireEvent.change(title, { target: { value: 'Cut' } }));
    await act(async () => void fireEvent.submit(title));
    expect(files.contents['Projects/Show/Tasks/Cut.md']).toContain('parent: "[[Projects/Show/Labels|Labels]]"');
    expect(drawn().getByRole('article', { name: 'Cut' })).toBeTruthy();
  });
});

describe('a task deleted from the panel', () => {
  const remove = (title: string) => click(panelOf(title).getByRole('button', { name: 'Delete the task' }));

  it('leaves the board alone, even with changes not saved', async () => {
    await opened(PEEKED);
    await choose('Done');
    await remove('Labels');
    expect(askToDelete).toHaveBeenCalledExactlyOnceWith(LABELS);
    expect(isOpen()).toBe(false);
    expect(drawn().queryByRole('article', { name: 'Labels' })).toBeNull();
    expect(visited).toEqual([BOARD]);
    expect(await panel.mayLeave()).toBe(true);
  });

  it('is refused with a sub-task left, and the panel says so', async () => {
    await opened({ ...BOARD, peek: 'Projects/Show/Lenders.md' });
    await remove('Lenders');
    expect(askToDelete).not.toHaveBeenCalled();
    expect(panelOf('Lenders').getByRole('alert').textContent).toMatch(/still has sub-tasks/);
  });

  it('stays, without a word, when the user says no', async () => {
    askToDelete.mockResolvedValue(false);
    await opened(PEEKED);
    await remove('Labels');
    expect(panelOf('Labels').queryByRole('alert')).toBeNull();
    expect(Object.keys(files.contents)).toContain(LABELS);
  });
});

describe('the text of the note', () => {
  it('has links that open their note, as the others of the pane do', async () => {
    await opened(PEEKED);
    await click(panelOf('Labels').getByRole('link', { name: 'the lenders' }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Projects/Show/Lenders.md', expect.anything());
  });

  it('leaves a link out of the vault to the browser', async () => {
    await opened(PEEKED);
    files.write(LABELS, `${NOTES[LABELS]}<a class="external-link" href="https://example.com" target="_blank">site</a>`);
    await settled();
    const link = panelOf('Labels').getByRole('link', { name: 'site' });
    let wasPrevented = true;
    const look = (event: Event) => {
      wasPrevented = event.defaultPrevented;
      event.preventDefault();
    };
    document.addEventListener('click', look, { once: true });
    fireEvent.click(link);
    expect(wasPrevented).toBe(false);
    expect(openNote).not.toHaveBeenCalled();
  });

  it('is made ready to be read again when Obsidian adds to it late', async () => {
    await opened(PEEKED);
    const text = panelOf('Labels').getByText(/^Ask/);
    await act(async () => text.insertAdjacentHTML('beforeend', '<input type="checkbox">'));
    expect(text.querySelector('input')?.disabled).toBe(true);
  });

  it('gives the rules of the formulas to one that comes late, in an embedded note', async () => {
    await opened(PEEKED);
    const rules = () => [...(host.shadowRoot?.querySelectorAll('style') ?? [])].map((style) => style.textContent);
    expect(rules()).not.toContain(MATH_CSS);
    const text = panelOf('Labels').getByText(/^Ask/);
    await act(async () => text.insertAdjacentHTML('beforeend', '<mjx-container></mjx-container>'));
    expect(rules()).toContain(MATH_CSS);
  });

  it('is drawn again only when it changed, and closed once it is gone', async () => {
    await opened(PEEKED);
    const before = panelOf('Labels').getByText(/^Ask/);
    files.write(LABELS, NOTES[LABELS].replace('owner: Ada', 'owner: Paul'));
    await settled();
    expect(panelOf('Labels').getByText(/^Ask/)).toBe(before);
    files.write(LABELS, '---\nstatus: To do\n---\n<p>Ask again.</p>');
    await settled();
    expect(panelOf('Labels').getByText('Ask again.')).toBeTruthy();
    expect(texts.closed).toHaveLength(1);
    await act(async () => pane.show(BOARD));
    expect(texts.closed).toHaveLength(2);
  });

  it('is said to be empty, or not to be text', async () => {
    await opened({ ...BOARD, peek: 'Projects/Show/Lenders.md' });
    expect(panelOf('Lenders').getByText('Nothing written here yet.')).toBeTruthy();
    files.write('Projects/Show/Lenders.md', '---\nstatus: Done\n---\nd�j� vu');
    await settled();
    expect(panelOf('Lenders').getByText(/isn't UTF-8 text/)).toBeTruthy();
  });
});

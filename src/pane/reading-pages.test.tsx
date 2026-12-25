// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent, within } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Language } from '@/shared/i18n/language';
import { BATCH_DELAY_MS, type LiveIndex } from '../live-index/live-index';
import type { GitHistory, GitSnapshot } from '../activity/git-history';
import type { FakeVault } from '../testing/fake-vault';
import { layOutByHand, type Layout } from '../testing/layout';
import { archivistOf, filingIn } from '../testing/archivist';
import { liveVault } from '../testing/live-vault';
import { NO_OWN_SETTINGS, type OwnSettings } from '../settings/own-settings';
import { noGit } from '../testing/no-git';
import { NO_TEXTS } from '../testing/no-texts';
import { mountPane, type MountedPane } from './mount-pane';
import { ARCHIVIST, DESK, drawerOn, pinnedOn, REGISTERS, type Page } from './pages';

const NOW = new Date('2026-12-16T09:05');
const NOTES = {
  'Work/Hub.md': 'Four words of text',
  'Work/Site/Copy.md': '[[Hub]] [[Never written]] [[plan.png]] [[Left out]]',
  'Home/Fan.md': '[[Hub]]',
  'Templates/Left out.md': '',
  'plan.png': '',
};

let files: FakeVault;
let liveIndex: LiveIndex;
let host: HTMLElement;
let pane: MountedPane;
let layout: Layout;
const openNote = vi.fn();
const openPage = vi.fn<(page: Page, event: MouseEvent | null) => void>();

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  layout = layOutByHand();
  openNote.mockReset();
  openPage.mockReset();
});

afterEach(() => {
  act(() => pane.unmount());
  host.remove();
  liveIndex.close();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

interface Opening {
  language?: Language;
  own?: Partial<OwnSettings>;
  gitHistory?: GitHistory;
}

async function opened(page: Page, { language = 'en', own, gitHistory = noGit() }: Opening = {}) {
  const configFiles = { 'templates.json': JSON.stringify({ folder: 'Templates' }) };
  const live = await liveVault(NOTES, { configFiles, ...(own && { own }) });
  ({ files, liveIndex } = live);
  files.createdAt = new Date('2026-12-14T09:00');
  await liveIndex.rebuild();
  host = document.body.appendChild(document.createElement('div'));
  pane = mountPane(host, {
    css: '',
    language,
    ...live.projects,
    archivist: archivistOf(live.projects),
    fileCard: filingIn(live.projects),
    keepPage: () => {},
    texts: NO_TEXTS,
    followDialog: () => () => {},
    followPanel: () => () => {},
    hasFile: (path) => files.files().includes(path),
    askToDelete: () => Promise.resolve(false),
    openTodaysDaily: () => Promise.resolve(),
    gitHistory,
    openLink: () => {},
    ownSettings: () => ({ ...NO_OWN_SETTINGS, ...own }),
    openSettings: () => {},
    openNote,
    openPage,
  });
  show(page);
}

const show = (page: Page) => act(() => pane.show(page));

function drawn() {
  const page = host.shadowRoot?.querySelector<HTMLElement>('.kasten-page');
  if (!page) throw new Error('The pane drew nothing');
  return within(page);
}

const region = (name: string | RegExp) => within(drawn().getByRole('region', { name }));
const settled = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(BATCH_DELAY_MS);
    await liveIndex.idle();
  });

const tabsShown = () =>
  within(drawn().getByRole('navigation', { name: /Sections|Rubriques/ }))
    .queryAllByRole('link')
    .map((tab) => tab.textContent);

describe('a new card', () => {
  const dialog = () => within(drawn().getByRole('dialog', { name: 'New card' }));
  const press = (button: HTMLElement) => act(async () => void fireEvent.click(button));
  const type = (field: string, value: string) =>
    act(() => void fireEvent.change(dialog().getByRole('textbox', { name: field }), { target: { value } }));
  const file = () => press(dialog().getByRole('button', { name: 'File it' }));

  it('is written from the header of any page, then opens from its link, which closes the dialog', async () => {
    await opened(REGISTERS);
    await press(drawn().getByRole('button', { name: '+ new card' }));
    type('Title', 'Why cards?');
    type('Text', 'They move.');
    await file();
    expect(files.contents['Inbox/Why cards.md']).toBe('They move.');
    await press(dialog().getByRole('link', { name: 'Inbox/Why cards.md' }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Inbox/Why cards.md', expect.anything());
    expect(drawn().queryByRole('dialog')).toBeNull();
  });

  it('is written over the page shown when the command asks, and says why it was not filed', async () => {
    await opened(REGISTERS);
    act(() => pane.writeCard());
    type('Title', '??');
    await file();
    expect(dialog().getByRole('alert')).toBeTruthy();
    expect(openPage).not.toHaveBeenCalled();
    await press(dialog().getByRole('button', { name: 'Cancel' }));
    expect(drawn().queryByRole('dialog')).toBeNull();
  });
});

describe('the tabs of the pane', () => {
  it("are the site's, in its order, without what Obsidian already has", async () => {
    await opened(DESK);
    expect(tabsShown()).toEqual([
      'The desk',
      'The drawer',
      'The corkboard',
      'The projects',
      'The archivist',
      'The registers',
    ]);
  });

  it.each<[string, Page]>([
    ['The drawer', drawerOn('')],
    ['The registers', REGISTERS],
  ])('open the page they name: %s', async (name, page) => {
    await opened(DESK);
    fireEvent.click(drawn().getByRole('link', { name }));
    expect(openPage).toHaveBeenCalledExactlyOnceWith(page, expect.anything());
    show(page);
    expect(drawn().getByRole('link', { name }).getAttribute('aria-current')).toBe('page');
  });

  it('follow the order of the settings, pinned ones among them, then come those it does not name', async () => {
    const pinned = [{ folder: 'Work', label: 'At work' }];
    await opened(DESK, { own: { pinned, tabs: { order: ['pinned:Work', 'plugin:gone', 'projects'], hidden: [] } } });
    expect(tabsShown()).toEqual([
      ...['At work', 'The projects', 'The desk', 'The drawer', 'The corkboard', 'The archivist', 'The registers'],
    ]);
  });

  it('leave out those the settings hide, whose pages open all the same', async () => {
    const own = { tabs: { order: [], hidden: ['registers', 'corkboard', 'archivist', 'projects'] } };
    await opened(REGISTERS, { own });
    expect(tabsShown()).toEqual(['The desk', 'The drawer']);
    expect(drawn().getByRole('group', { name: 'Days with new cards' })).toBeTruthy();
  });

  it('bring the current one into sight again once the settings moved it out', async () => {
    // Tabs of 100 px in a strip of 200: jsdom lays nothing out.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.tagName !== 'A') return new DOMRect(0, 0, 200, 40);
      const position = [...(this.parentElement?.children ?? [])].indexOf(this);
      return new DOMRect(position * 100 - (this.parentElement?.scrollLeft ?? 0), 0, 100, 40);
    });
    const own = { tabs: { order: ['registers'], hidden: [] as string[] } };
    await opened(REGISTERS, { own });
    const strip = drawn().getByRole('navigation', { name: 'Sections' });
    expect(strip.scrollLeft).toBe(0);
    own.tabs = { order: [], hidden: [] };
    await act(() => liveIndex.rebuild());
    expect(strip.scrollLeft).toBe(400);
  });

  it('may all be hidden: the plate still leads to the desk', async () => {
    const hidden = ['desk', 'drawer', 'corkboard', 'projects', 'archivist', 'registers'];
    await opened(REGISTERS, { own: { tabs: { order: [], hidden } } });
    expect(tabsShown()).toEqual([]);
    fireEvent.click(drawn().getByRole('link', { name: /KASTEN/ }));
    expect(openPage).toHaveBeenCalledExactlyOnceWith(DESK, expect.anything());
  });
});

describe('the language of the pane', () => {
  it('changes where it is, its dates with it', async () => {
    await opened(DESK, { own: { tabs: { order: [], hidden: ['corkboard'] } } });
    expect(drawn().getByText('DAILY · 12/16/2026')).toBeTruthy();
    act(() => pane.speak('fr'));
    expect(drawn().getByText('DAILY · 16/12/2026')).toBeTruthy();
    expect(tabsShown()).toEqual(['Le bureau', 'Le tiroir', 'Les projets', "L'archiviste", 'Les registres']);
    act(() => pane.speak('en'));
    expect(tabsShown()[0]).toBe('The desk');
  });

  it('leaves what is being typed as it was', async () => {
    await opened(ARCHIVIST);
    const question = () => drawn().getByRole<HTMLTextAreaElement>('textbox');
    fireEvent.change(question(), { target: { value: 'Who made it?' } });
    act(() => pane.speak('fr'));
    expect(question().value).toBe('Who made it?');
    expect(drawn().getByRole('button', { name: 'Demander' })).toBeTruthy();
  });
});

describe('the drawer', () => {
  it('goes down the folders, each a page of the tab, and opens a note', async () => {
    await opened(drawerOn(''));
    fireEvent.click(within(drawn().getByRole('navigation', { name: 'Drawers' })).getByRole('link', { name: /Work/ }));
    expect(openPage).toHaveBeenLastCalledWith(drawerOn('Work'), expect.anything());
    show(drawerOn('Work'));
    fireEvent.click(drawn().getByRole('link', { name: /^Site/ }));
    expect(openPage).toHaveBeenLastCalledWith(drawerOn('Work/Site'), expect.anything());
    fireEvent.click(drawn().getByRole('link', { name: 'Hub' }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Work/Hub.md', expect.anything());
  });

  it('follows the vault', async () => {
    await opened(drawerOn('Work'));
    files.write('Work/New.md', '');
    await settled();
    expect(drawn().getByRole('link', { name: 'New' })).toBeTruthy();
  });

  it('says so when its folder left the vault, and leads back to the whole vault', async () => {
    await opened(drawerOn('Work/Site'));
    files.delete('Work/Site/Copy.md');
    await settled();
    expect(drawn().getByRole('heading', { name: 'Site' })).toBeTruthy();
    expect(drawn().getByRole('alert').textContent).toBe("This folder isn't in the drawer.");
    fireEvent.click(drawn().getByRole('link', { name: 'The whole vault' }));
    expect(openPage).toHaveBeenLastCalledWith(drawerOn(''), expect.anything());
  });
});

describe('a pinned tab', () => {
  const pinned = [
    { folder: 'Work', label: 'At work' },
    { folder: 'Empty', label: 'Nothing yet' },
  ];
  const tabs = () => within(drawn().getByRole('navigation', { name: 'Sections' })).getAllByRole('link');
  const currentTabs = () => tabs().filter((tab) => tab.getAttribute('aria-current') === 'page');

  it('comes after the pages of Kasten, in the order of the settings, and opens its folder', async () => {
    await opened(DESK, { own: { pinned } });
    const names = tabs().map((tab) => tab.textContent);
    expect(names.slice(names.indexOf('The registers'))).toEqual(['The registers', 'At work', 'Nothing yet']);
    fireEvent.click(drawn().getByRole('link', { name: 'At work' }));
    expect(openPage).toHaveBeenCalledExactlyOnceWith(pinnedOn('Work'), expect.anything());
  });

  it('goes down its folder without leaving it, comes back up by the path, and opens a note', async () => {
    await opened(pinnedOn('Work'), { own: { pinned } });
    expect(drawn().getByRole('heading', { level: 1, name: 'At work' })).toBeTruthy();
    fireEvent.click(drawn().getByRole('link', { name: 'Hub' }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Work/Hub.md', expect.anything());
    fireEvent.click(drawn().getByRole('link', { name: /^Site/ }));
    expect(openPage).toHaveBeenLastCalledWith(pinnedOn('Work', 'Work/Site'), expect.anything());
    show(pinnedOn('Work', 'Work/Site'));
    expect(currentTabs().map((tab) => tab.textContent)).toEqual(['At work']);
    const path = within(drawn().getByRole('navigation', { name: 'Card path' }));
    fireEvent.click(path.getByRole('link', { name: 'At work' }));
    expect(openPage).toHaveBeenLastCalledWith(pinnedOn('Work'), expect.anything());
  });

  it('says its folder holds no note yet, then shows the first one', async () => {
    await opened(pinnedOn('Empty'), { own: { pinned } });
    expect(drawn().getByText('The folder Empty holds no note yet.')).toBeTruthy();
    files.write('Empty/First.md', '');
    await settled();
    expect(drawn().getByRole('link', { name: 'First' })).toBeTruthy();
  });

  it('says so when a folder under its own left the vault, and leads back to the tab', async () => {
    await opened(pinnedOn('Work', 'Work/Site'), { own: { pinned } });
    files.delete('Work/Site/Copy.md');
    await settled();
    const page = within(drawn().getByRole('main'));
    expect(page.getByRole('alert').textContent).toBe("This folder isn't in the drawer.");
    fireEvent.click(page.getByRole('link', { name: 'At work' }));
    expect(openPage).toHaveBeenLastCalledWith(pinnedOn('Work'), expect.anything());
  });

  it('says so once it is no longer pinned, and leads to its folder in the drawer', async () => {
    const own = { pinned };
    await opened(pinnedOn('Work', 'Work/Site'), { own });
    own.pinned = [];
    await act(() => liveIndex.rebuild());
    expect(currentTabs()).toEqual([]);
    expect(drawn().getByRole('alert').textContent).toBe('This folder no longer has a tab of its own.');
    fireEvent.click(drawn().getByRole('link', { name: 'See it in the folders' }));
    expect(openPage).toHaveBeenLastCalledWith(drawerOn('Work/Site'), expect.anything());
  });
});

/** What git answers, without starting one: `src/activity/git-history.test.ts` starts it. */
function gitAnswering(answers: GitSnapshot[]) {
  const listeners = new Set<() => void>();
  let snapshot: GitSnapshot = { days: null, problem: null };
  const look = vi.fn(() => {
    snapshot = answers.shift() ?? snapshot;
    for (const listener of listeners) listener();
    return Promise.resolve();
  });
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const history: Pick<GitHistory, 'look' | 'lookAgain' | 'subscribe' | 'getSnapshot'> = {
    ...{ look, lookAgain: look, subscribe },
    getSnapshot: () => snapshot,
  };
  return { look, gitHistory: history as GitHistory };
}

describe('the git history', () => {
  const days = {
    activity: new Map([['2026-12-10', 7]]),
    creations: new Map([['2026-11-10', 3]]),
  };

  it('stamps the days of the registers with the notes changed', async () => {
    const { gitHistory, look } = gitAnswering([{ days, problem: null }]);
    await opened(REGISTERS, { gitHistory });
    expect(look).toHaveBeenCalledOnce();
    expect(drawn().getByRole('group', { name: 'Active days' })).toBeTruthy();
    expect(drawn().getByTitle(/December 10.*: 7 visits/)).toBeTruthy();
  });

  it('stamps the loan card of the desk with the notes created', async () => {
    const { gitHistory } = gitAnswering([{ days, problem: null }]);
    await opened(DESK, { gitHistory });
    expect(drawn().getByTitle('3 notes created in November 2026')).toBeTruthy();
    expect(drawn().queryByRole('alert')).toBeNull();
  });

  it.each([
    { page: DESK, counted: () => drawn().getByTitle('3 notes created in December 2026') },
    { page: REGISTERS, counted: () => drawn().getByRole('group', { name: 'Days with new cards' }) },
  ])('leaves the files to count when it cannot be read, and says so on $page.page', async ({ page, counted }) => {
    const problem = 'fatal: not a git repository';
    const { gitHistory } = gitAnswering([
      { days: null, problem },
      { days, problem: null },
    ]);
    await opened(page, { gitHistory });
    expect(drawn().getByRole('alert').textContent).toContain(problem);
    expect(counted()).toBeTruthy();
    act(() => void fireEvent.click(drawn().getByRole('button', { name: 'Try again' })));
    expect(drawn().queryByRole('alert')).toBeNull();
  });
});

describe('the registers', () => {
  it('count the vault, and lead to its notes and its drawers', async () => {
    await opened(REGISTERS);
    expect(drawn().getByRole('group', { name: 'Cards' }).textContent).toContain('3');
    fireEvent.click(region('Most cited').getByRole('link', { name: 'Hub' }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Work/Hub.md', expect.anything());
    fireEvent.click(region('Inventory by drawer').getByRole('link', { name: /Work/ }));
    expect(openPage).toHaveBeenLastCalledWith(drawerOn('Work'), expect.anything());
  });

  it('stamp the days notes were created, and say so', async () => {
    await opened(REGISTERS);
    const calendar = region(/THE CARDS CREATED SINCE DECEMBER 14, 2026|THE CARDS CREATED SINCE 14 DECEMBER 2026/);
    expect(calendar.getByTitle(/: 3 new cards$/)).toBeTruthy();
    expect(drawn().queryByText(/visit/)).toBeNull();
  });

  it('ask for the missing notes only, not for a file that is no note nor for one the settings leave out', async () => {
    await opened(REGISTERS);
    const missing = region('CARDS TO WRITE');
    expect(missing.getByText('Never written')).toBeTruthy();
    expect(missing.queryByText('plan.png')).toBeNull();
    expect(missing.queryByText('Left out')).toBeNull();
  });

  it('stop asking for a file as soon as it is there, even one the index leaves out', async () => {
    await opened(REGISTERS);
    files.write('Work/New.md', '[[Weekly]] [[budget.xlsx]]');
    await settled();
    expect(region('CARDS TO WRITE').getByText('Weekly')).toBeTruthy();
    files.write('Templates/Weekly.md', '');
    files.write('budget.xlsx', '');
    await settled();
    expect(region('CARDS TO WRITE').queryByText('Weekly')).toBeNull();
    expect(region('CARDS TO WRITE').queryByText('budget.xlsx')).toBeNull();
    files.delete('Templates/Weekly.md');
    await settled();
    expect(region('CARDS TO WRITE').getByText('Weekly')).toBeTruthy();
  });

  it('are worked out again only once they are shown, when the vault changed behind another tab', async () => {
    await opened(REGISTERS);
    act(() => layout.resize(0, 0));
    performance.clearMeasures('kasten:registers');
    files.write('Work/New.md', '');
    await settled();
    expect(performance.getEntriesByName('kasten:registers')).toEqual([]);
    act(() => layout.resize(800, 600));
    expect(performance.getEntriesByName('kasten:registers')).toHaveLength(1);
    expect(drawn().getByRole('group', { name: 'Cards' }).textContent).toContain('4');
  });

  it('speak French', async () => {
    await opened(REGISTERS, { language: 'fr' });
    expect(drawn().getByRole('heading', { level: 1, name: 'Les registres' })).toBeTruthy();
    expect(region(/LES FICHES CRÉÉES DEPUIS LE/).getByTitle(/: 3 nouvelles fiches$/)).toBeTruthy();
  });
});

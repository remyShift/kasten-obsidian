// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import type { Language } from '@/shared/i18n/language';
import { UnusableDailyError } from '../daily/todays-daily';
import { BATCH_DELAY_MS, LiveIndex } from '../live-index/live-index';
import { NO_OWN_SETTINGS, type OwnSettings } from '../settings/own-settings';
import { noGit } from '../testing/no-git';
import { readVaultSettings } from '../settings/vault-settings';
import { archivistOf, filingIn } from '../testing/archivist';
import { giveDialogsTo } from '../testing/dialogs';
import { FakeVault } from '../testing/fake-vault';
import { layOutByHand, type Layout } from '../testing/layout';
import { NO_TEXTS } from '../testing/no-texts';
import { vaultAccess } from '../vault-access/vault-access';
import { mountPane, type MountedPane } from './mount-pane';
import { paneMessagesFor } from './messages';
import { DESK, PROJECTS, type Page } from './pages';

const CSS = '.card { color: red }';
const en = paneMessagesFor('en');
const NOW = new Date('2026-12-16T09:05');

const NOTES = {
  'Work/First.md': 'See [[Second]]',
  'Work/Second.md': '',
  'Home/Third.md': '[[Second]]',
  'Alone.md': '',
  'Journal/2026-06-16.md': '',
  'Journal/2026-12-14.md': '',
};

let vault: FakeVault;
let liveIndex: LiveIndex;
let host: HTMLElement;
let pane: MountedPane;
let own: OwnSettings;
let layout: Layout;
const openNote = vi.fn();
const openPage = vi.fn<(page: Page, event: MouseEvent | null) => void>();
const openTodaysDaily = vi.fn<() => Promise<void>>();

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  openNote.mockReset();
  openPage.mockReset();
  openTodaysDaily.mockReset().mockResolvedValue();
  own = NO_OWN_SETTINGS;
  layout = layOutByHand();
  const configFiles = new Map([['daily-notes.json', JSON.stringify({ folder: 'Journal' })]]);
  const readConfigFile = (path: string) => Promise.resolve(configFiles.get(path) ?? null);
  vault = new FakeVault(NOTES);
  vault.createdAt = new Date('2026-12-01T09:00');
  liveIndex = new LiveIndex({
    vault,
    readSettings: () => readVaultSettings(readConfigFile, { locale: 'en', own }),
  });
  vault.onEvent((event) => liveIndex.record(event));
  host = document.body.appendChild(document.createElement('div'));
  pane = mountedIn(host, 'en');
  act(() => pane.show(DESK));
});

function mountedIn(element: HTMLElement, language: Language) {
  const opened = { openNote, openPage, openTodaysDaily, openSettings: () => {} };
  const followed = { followDialog: () => () => {}, followPanel: () => () => {} };
  const ofThePanel = { texts: NO_TEXTS, askToDelete: () => Promise.resolve(false), ...followed };
  const hasFile = (path: string) => vault.files().includes(path);
  const access = vaultAccess(vault);
  return mountPane(element, {
    css: CSS,
    liveIndex,
    language,
    vault: access,
    archivist: archivistOf({ liveIndex, vault: access }),
    fileCard: filingIn({ vault: access }),
    keepPage: () => {},
    gitHistory: noGit(),
    openLink: () => {},
    ownSettings: () => own,
    hasFile,
    ...opened,
    ...ofThePanel,
  });
}

afterEach(() => {
  act(() => pane.unmount());
  host.remove();
  liveIndex.close();
  vi.useRealTimers();
});

function drawn() {
  const page = host.shadowRoot?.querySelector<HTMLElement>('.kasten-page');
  if (!page) throw new Error('The pane drew nothing');
  return within(page);
}

const rebuild = () => act(() => liveIndex.rebuild());
const settled = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(BATCH_DELAY_MS);
    await liveIndex.idle();
  });

describe('the pane', () => {
  it('draws in a shadow root, with its stylesheet', () => {
    expect(host.shadowRoot?.querySelector('style')?.textContent).toBe(CSS);
    expect(screen.queryByText(en.reading)).toBeNull();
    expect(drawn().getByText(en.reading)).toBeTruthy();
  });

  it('has the name of the settings on its plate, before the vault is read and after', async () => {
    own = { ...NO_OWN_SETTINGS, owner: 'Sam' };
    act(() => pane.show(DESK));
    expect(drawn().getByText('KASTEN · SAM')).toBeTruthy();
    await rebuild();
    expect(drawn().getByText('KASTEN · SAM')).toBeTruthy();
  });

  it('has the tabs of the settings before the vault is read, so that a hidden one never shows', () => {
    own = { ...NO_OWN_SETTINGS, tabs: { order: ['projects'], hidden: ['corkboard'] } };
    act(() => pane.show(PROJECTS));
    const tabs = within(drawn().getByRole('navigation', { name: 'Sections' })).getAllByRole('link');
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      ...['The projects', 'The desk', 'The drawer', 'The archivist', 'The registers'],
    ]);
  });

  it('draws nothing until it is told its page, so that a tab on the projects never shows the desk', () => {
    const other = document.body.appendChild(document.createElement('div'));
    const unshown = mountedIn(other, 'en');
    expect(other.shadowRoot?.childElementCount).toBe(0);
    act(() => unshown.unmount());
    other.remove();
  });

  it("shows the site's cards once the vault is read, the question among them", async () => {
    own = { ...NO_OWN_SETTINGS, shelves: [{ folder: 'Home', label: 'At home' }] };
    await rebuild();
    for (const card of ['DAILY · 12/16/2026', '3 ORPHANS', 'ON THE PILE', 'MOST CITED', 'AT HOME']) {
      expect(drawn().getByText(card)).toBeTruthy();
    }
    expect(drawn().getByText(/LOAN CARD/)).toBeTruthy();
    expect(drawn().getByTitle('6 notes created in December 2026')).toBeTruthy();
    expect(drawn().getByText(/ON THIS DAY/)).toBeTruthy();
    expect(drawn().getByText('2 backlinks')).toBeTruthy();
    expect(drawn().getByText(/QUESTION CARD/)).toBeTruthy();
    expect(drawn().queryByRole('alert')).toBeNull();
  });

  it('follows the vault', async () => {
    await rebuild();
    vault.write('Fresh.md', '');
    await settled();
    expect(drawn().getByRole('link', { name: /Fresh/ })).toBeTruthy();
    expect(drawn().getByText('4 ORPHANS')).toBeTruthy();
  });

  it('is worked out again only once it is shown, when the vault changed behind another tab', async () => {
    await rebuild();
    const desk = () => performance.getEntriesByName('kasten:desk').at(-1);
    const shownBefore = desk();
    act(() => layout.resize(0, 0));
    vault.write('Fresh.md', '');
    await settled();
    expect(desk()).toBe(shownBefore);
    expect(drawn().queryByRole('link', { name: /Fresh/ })).toBeNull();
    act(() => layout.resize(800, 600));
    expect(desk()).not.toBe(shownBefore);
    expect(drawn().getByRole('link', { name: /Fresh/ })).toBeTruthy();
    expect(drawn().getByText('4 ORPHANS')).toBeTruthy();
  });

  it('in a window of its own, hears of its size from that window, which renders even when the main one does not', async () => {
    // The main window's pane works out no desk of its own meanwhile.
    act(() => pane.show(PROJECTS));
    const frame = document.body.appendChild(document.createElement('iframe'));
    const ownWindow = frame.contentWindow!;
    const ownLayout = layOutByHand(ownWindow);
    giveDialogsTo((ownWindow as unknown as typeof globalThis).HTMLDialogElement);
    const other = ownWindow.document.body.appendChild(ownWindow.document.createElement('div'));
    const desk = mountedIn(other, 'en');
    act(() => desk.show(DESK));
    await rebuild();
    const lastDesk = () => performance.getEntriesByName('kasten:desk').at(-1);
    const shownBefore = lastDesk();
    act(() => ownLayout.resize(0, 0));
    vault.write('Fresh.md', '');
    await settled();
    expect(lastDesk()).toBe(shownBefore);
    act(() => ownLayout.resize(800, 600));
    expect(within(other.shadowRoot as unknown as HTMLElement).getByRole('link', { name: /Fresh/ })).toBeTruthy();
    act(() => desk.unmount());
    frame.remove();
  });

  it('turns to the next day while it stays open', async () => {
    await rebuild();
    await act(() => vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000));
    expect(drawn().getByText('DAILY · 12/17/2026')).toBeTruthy();
  });

  it('takes the light or the dark theme', () => {
    pane.setTheme('dark');
    expect(host.dataset.theme).toBe('dark');
    pane.setTheme('light');
    expect(host.dataset.theme).toBe('light');
  });
});

describe('a link of the desk', () => {
  it('opens its note, with the keys held down, and leads nowhere by itself', async () => {
    vault.write('Work/50% off #1.md', '');
    await rebuild();
    const link = drawn().getByRole('link', { name: /50% off #1/ });
    const wentOn = fireEvent.click(link, { metaKey: true });
    expect(wentOn).toBe(false);
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Work/50% off #1.md', expect.objectContaining({ metaKey: true }));
  });

  it('opens its note with the middle button, and not with the right one', async () => {
    await rebuild();
    const link = drawn().getByRole('link', { name: /Alone/ });
    fireEvent(link, new MouseEvent('auxclick', { bubbles: true, button: 2 }));
    expect(openNote).not.toHaveBeenCalled();
    fireEvent(link, new MouseEvent('auxclick', { bubbles: true, button: 1 }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Alone.md', expect.objectContaining({ button: 1 }));
  });
});

describe('the daily card', () => {
  const button = () => drawn().getByRole('button', { name: "Today's daily" });

  it("has a button for today's, and a link to the last one, while today's is missing", async () => {
    await rebuild();
    fireEvent.click(button());
    expect(openTodaysDaily).toHaveBeenCalledOnce();
    await act(async () => {});
    fireEvent.click(drawn().getByRole('link', { name: en.openLastDaily }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Journal/2026-12-14.md', expect.anything());
  });

  it("only opens today's once it is there", async () => {
    vault.write('Journal/2026-12-16.md', '');
    await rebuild();
    expect(drawn().queryByRole('button', { name: "Today's daily" })).toBeNull();
    fireEvent.click(drawn().getByRole('link', { name: "Today's daily" }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Journal/2026-12-16.md', expect.anything());
  });

  it.each([
    [new UnusableDailyError('noTemplate'), en.dailyTrouble.noTemplate],
    [new Error('disk full'), 'disk full'],
  ])('says why it could not open it, and lets try again', async (failure, reason) => {
    await rebuild();
    openTodaysDaily.mockRejectedValueOnce(failure);
    await act(async () => void fireEvent.click(button()));
    expect(drawn().getByRole('alert').textContent).toContain(reason);
    await act(async () => void fireEvent.click(button()));
    expect(drawn().queryByRole('alert')).toBeNull();
  });
});

describe('what the index could not follow', () => {
  it('is said when the index stopped following the vault, which stays shown, and a button rebuilds it', async () => {
    vi.useRealTimers();
    await rebuild();
    vault.readingError = new Error('disk unplugged');
    await rebuild();
    const alert = drawn().getByRole('alert');
    expect(alert.textContent).toContain(en.outdated);
    expect(alert.textContent).toContain('disk unplugged');
    expect(drawn().getByText('ON THE PILE')).toBeTruthy();

    vault.readingError = null;
    await userEvent.click(drawn().getByRole('button', { name: en.rebuildIndex }));
    await act(() => liveIndex.idle());
    expect(drawn().queryByRole('alert')).toBeNull();
  });

  it('is said when the vault could not be read at all', async () => {
    vault.readingError = new Error('disk unplugged');
    await rebuild();
    expect(drawn().getByRole('alert').textContent).toContain(en.unreadable);
    expect(drawn().queryByText(en.reading)).toBeNull();
  });

  it('names the notes left out, the first ones when there are many, beside the desk', async () => {
    for (let note = 1; note <= 8; note += 1) vault.write(`Locked ${note}.md`, '');
    for (let note = 1; note <= 8; note += 1) vault.unreadable.add(`Locked ${note}.md`);
    await rebuild();
    const alert = drawn().getByRole('alert');
    expect(alert.textContent).toContain(en.leftOut(8));
    expect(
      within(alert)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([...[1, 2, 3, 4, 5].map((note) => `Locked ${note}.md`), en.andMore(3)]);
    expect(within(alert).getByText('Locked 1.md').title).toBe('no access to Locked 1.md');
    expect(drawn().getByText('ON THE PILE')).toBeTruthy();
  });
});

describe('the header of every page', () => {
  const tab = (name: string) => drawn().getByRole('link', { name });

  it('has the plate, the number of notes once they are read, and a tab for the desk and one for the projects', async () => {
    expect(drawn().getByText('KASTEN')).toBeTruthy();
    expect(drawn().queryByText(/cards, filed/)).toBeNull();
    await rebuild();
    expect(drawn().getByText(/6 cards, filed/)).toBeTruthy();
    expect(tab('The desk').getAttribute('aria-current')).toBe('page');
    expect(tab('The projects').getAttribute('aria-current')).toBeNull();
    act(() => pane.show(PROJECTS));
    expect(tab('The desk').getAttribute('aria-current')).toBeNull();
    expect(tab('The projects').getAttribute('aria-current')).toBe('page');
  });

  it('opens a page with the keys held down, and leads nowhere by itself', () => {
    expect(fireEvent.click(tab('The projects'), { metaKey: true })).toBe(false);
    expect(openPage).toHaveBeenCalledExactlyOnceWith(PROJECTS, expect.objectContaining({ metaKey: true }));
    fireEvent.click(drawn().getByText('KASTEN'));
    expect(openPage).toHaveBeenLastCalledWith(DESK, expect.anything());
    expect(openNote).not.toHaveBeenCalled();
  });
});

describe('another page', () => {
  it('starts at its top', async () => {
    await rebuild();
    const scroller = host.shadowRoot?.querySelector('.kasten-scroll');
    if (!scroller) throw new Error('Nothing scrolls');
    scroller.scrollTop = 300;
    await settled();
    expect(scroller.scrollTop).toBe(300);
    act(() => pane.show(PROJECTS));
    expect(scroller.scrollTop).toBe(0);
  });

  it('is the only one worked out', async () => {
    act(() => pane.show(PROJECTS));
    performance.clearMeasures('kasten:desk');
    await rebuild();
    expect(performance.getEntriesByName('kasten:desk')).toEqual([]);
    act(() => pane.show(DESK));
    expect(performance.getEntriesByName('kasten:desk')).toHaveLength(1);
  });
});

describe('the projects', () => {
  const PROJECT_NOTES = {
    'Projects/Exhibition/Exhibition.md': '---\ncolumns: [To do, Done]\n---\n',
    'Projects/Exhibition/Labels.md': '---\nstatus: To do\n---\n',
    'Projects/Exhibition/Lenders.md': '---\nstatus: Done\n---\n',
    'Projects/Loose.md': '',
    'Projects/Task template.md': '---\nstatus:\n---\n',
  };
  const holdProjects = () => {
    for (const [path, text] of Object.entries(PROJECT_NOTES)) vault.write(path, text);
  };
  const showProjects = async () => {
    act(() => pane.show(PROJECTS));
    await rebuild();
  };
  const project = (name: RegExp) => drawn().getByRole('link', { name });
  const nameOne = async (name: string) => {
    fireEvent.change(drawn().getByRole('textbox', { name: 'Project name' }), { target: { value: name } });
    await act(async () => void fireEvent.click(drawn().getByRole('button', { name: 'Create the project' })));
  };

  it('are listed with how far they got, and the loose notes of their folder beside them', async () => {
    holdProjects();
    await showProjects();
    expect(project(/Exhibition/).textContent).toContain('2 tasks');
    expect(
      within(project(/Exhibition/))
        .getByRole('progressbar')
        .getAttribute('aria-valuenow'),
    ).toBe('1');
    expect(project(/Task template/).textContent).toContain('General template');
    fireEvent.click(project(/Loose/));
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Projects/Loose.md', expect.anything());
    fireEvent.click(project(/Exhibition/), { metaKey: true });
    const board: Page = { page: 'project', name: 'Exhibition', view: 'board' };
    expect(openPage).toHaveBeenCalledExactlyOnceWith(board, expect.objectContaining({ metaKey: true }));
  });

  it('follow the vault', async () => {
    holdProjects();
    await showProjects();
    vault.write('Projects/Exhibition/Labels.md', '---\nstatus: Done\n---\n');
    await settled();
    expect(
      within(project(/Exhibition/))
        .getByRole('progressbar')
        .getAttribute('aria-valuenow'),
    ).toBe('2');
  });

  it('get a new one, whose page opens in the tab', async () => {
    holdProjects();
    await showProjects();
    await nameOne('Summer show');
    expect(vault.files()).toContain('Projects/Summer show/Summer show.base');
    expect(openPage).toHaveBeenCalledExactlyOnceWith({ page: 'project', name: 'Summer show', view: 'board' }, null);
    expect(project(/Summer show/)).toBeTruthy();
  });

  it('say why a name is refused, and leave the vault as it was', async () => {
    holdProjects();
    await showProjects();
    const before = vault.contents;
    await nameOne('exhibition');
    expect(drawn().getByRole('alert').textContent).toBe('A project already goes by that name.');
    expect(vault.contents).toEqual(before);
    expect(openPage).not.toHaveBeenCalled();
  });

  it('invite to create the first one in a vault without any', async () => {
    await showProjects();
    expect(drawn().getByText(/No projects yet/)).toBeTruthy();
    await nameOne('First');
    expect(vault.files()).toContain('Projects/First/First.md');
  });
});

describe('the pages in French', () => {
  it('speak it from the header down', async () => {
    act(() => pane.unmount());
    host.remove();
    host = document.body.appendChild(document.createElement('div'));
    pane = mountedIn(host, 'fr');
    act(() => pane.show(PROJECTS));
    await rebuild();
    expect(drawn().getByRole('link', { name: 'Le bureau' })).toBeTruthy();
    expect(drawn().getByRole('heading', { name: 'Les projets' })).toBeTruthy();
  });
});

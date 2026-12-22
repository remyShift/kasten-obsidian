// @vitest-environment jsdom
import { act } from 'react';
import { fireEvent, within } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BATCH_DELAY_MS, type LiveIndex } from '../live-index/live-index';
import type { FakeVault } from '../testing/fake-vault';
import { layOutByHand, type Layout } from '../testing/layout';
import { liveVault } from '../testing/live-vault';
import { NO_TEXTS } from '../testing/no-texts';
import { paneMessagesFor } from './messages';
import { mountPane, type MountedPane } from './mount-pane';
import { CORKBOARD, corkboardOn, DESK, type Page } from './pages';

const NOTES = {
  'Work/Hub.md': '[[Spoke]]',
  'Work/Spoke.md': '[[Hub]] [[Rim]]',
  'Work/Rim.md': '',
  'Home/Fan.md': '[[Hub]]',
  'Home/Alone.md': '',
};
const HUB = 'Work/Hub.md';
const DOUBLE_CLICK_MS = 500;
const en = paneMessagesFor('en');

let files: FakeVault;
let liveIndex: LiveIndex;
let host: HTMLElement;
let pane: MountedPane;
let layout: Layout;
const openNote = vi.fn();
const openPage = vi.fn<(page: Page, event: MouseEvent | null) => void>();

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  layout = layOutByHand();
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

async function opened(page: Page, notes: Record<string, string> = NOTES) {
  const live = await liveVault(notes);
  ({ files, liveIndex } = live);
  host = document.body.appendChild(document.createElement('div'));
  const followed = { followDialog: () => () => {}, followPanel: () => () => {} };
  pane = mountPane(host, {
    css: '',
    language: 'en',
    ...live.projects,
    ...followed,
    texts: NO_TEXTS,
    hasFile: (path) => files.files().includes(path),
    askToDelete: () => Promise.resolve(false),
    openTodaysDaily: () => Promise.resolve(),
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

const board = () => drawn().getByRole('group', { name: /^Corkboard centered on/ });
const cards = () =>
  within(board())
    .getAllByRole('link')
    .map((card) => card.getAttribute('aria-label'));
const card = (name: string) => within(board()).getByRole('link', { name: new RegExp(`^${name},`) });
const settled = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(BATCH_DELAY_MS);
    await liveIndex.idle();
  });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('the corkboard', () => {
  it('has its tab between the desk and the projects, which opens it on the most cited note', async () => {
    await opened(DESK);
    const tabs = within(drawn().getByRole('navigation', { name: 'Sections' })).getAllByRole('link');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['The desk', 'The corkboard', 'The projects']);
    fireEvent.click(drawn().getByRole('link', { name: 'The corkboard' }));
    expect(openPage).toHaveBeenCalledExactlyOnceWith(corkboardOn(HUB), expect.anything());
    show(corkboardOn(HUB));
    expect(drawn().getByRole('link', { name: 'The corkboard' }).getAttribute('aria-current')).toBe('page');
    expect(drawn().getByRole('link', { name: 'The projects' }).getAttribute('aria-current')).toBeNull();
  });

  it('pins the notes linked to its centre around it', async () => {
    await opened(corkboardOn(HUB));
    expect(drawn().getByRole('heading', { name: 'Hub' })).toBeTruthy();
    expect(cards().toSorted()).toEqual(['Fan, 0 backlinks', 'Hub, 2 backlinks', 'Spoke, 1 backlink']);
  });

  it('is centred on the most cited note when the tab names none, as when the vault was not read yet', async () => {
    await opened(CORKBOARD);
    expect(drawn().getByRole('heading', { name: 'Hub' })).toBeTruthy();
  });

  it('says what it waits for in a vault without a link', async () => {
    await opened(DESK, { 'One.md': '', 'Two.md': '' });
    fireEvent.click(drawn().getByRole('link', { name: 'The corkboard' }));
    expect(openPage).toHaveBeenCalledExactlyOnceWith(CORKBOARD, expect.anything());
    show(CORKBOARD);
    expect(drawn().getByText(/waiting for its first link/)).toBeTruthy();
  });

  it('says its note is gone once it is, with the way to another', async () => {
    await opened(corkboardOn(HUB));
    files.delete(HUB);
    await settled();
    expect(drawn().getByRole('heading', { name: 'Hub' })).toBeTruthy();
    expect(drawn().getByRole('alert').textContent).toBe(en.missingNote);
    fireEvent.click(drawn().getByRole('link', { name: en.mostCited }));
    expect(openPage).toHaveBeenCalledExactlyOnceWith(corkboardOn('Work/Rim.md'), expect.anything());
  });

  it('follows the vault', async () => {
    await opened(corkboardOn(HUB));
    files.write('Home/Alone.md', '[[Hub]]');
    await settled();
    expect(cards()).toContain('Alone, 0 backlinks');
  });

  it('is worked out again only once it is shown, when the vault changed behind another tab', async () => {
    await opened(corkboardOn(HUB));
    act(() => layout.resize(0, 0));
    files.write('Home/Alone.md', '[[Hub]]');
    await settled();
    expect(cards()).not.toContain('Alone, 0 backlinks');
    act(() => layout.resize(800, 600));
    expect(cards()).toContain('Alone, 0 backlinks');
  });

  it('goes further, closer, and by folders', async () => {
    await opened(corkboardOn(HUB));
    fireEvent.click(drawn().getByRole('link', { name: 'Wider' }));
    expect(openPage).toHaveBeenLastCalledWith({ ...corkboardOn(HUB), depth: 2 }, expect.anything());
    fireEvent.click(drawn().getByRole('link', { name: 'Whole vault' }));
    expect(openPage).toHaveBeenLastCalledWith({ ...corkboardOn(HUB), depth: 'all' }, expect.anything());
    fireEvent.click(drawn().getByRole('link', { name: 'By folders' }));
    expect(openPage).toHaveBeenLastCalledWith({ ...corkboardOn(HUB), by: 'folders' }, expect.anything());
    show({ ...corkboardOn(HUB), by: 'folders' });
    expect(drawn().getByText('The Work folder')).toBeTruthy();
    expect(cards().toSorted()).toEqual(['Hub, 2 backlinks', 'Rim, 1 backlink', 'Spoke, 1 backlink']);
  });

  it('opens the note in its middle from its ticket', async () => {
    await opened(corkboardOn(HUB));
    fireEvent.click(drawn().getByRole('link', { name: 'Open the card →' }));
    expect(openNote).toHaveBeenCalledExactlyOnceWith(HUB, expect.anything());
  });
});

describe('a card of the corkboard', () => {
  it('is centred by a click, once it cannot be the first half of a double click', async () => {
    await opened(corkboardOn(HUB));
    fireEvent.click(card('Spoke'), { detail: 1 });
    expect(openPage).not.toHaveBeenCalled();
    await wait(DOUBLE_CLICK_MS);
    expect(openPage).toHaveBeenCalledExactlyOnceWith(corkboardOn('Work/Spoke.md'), null);
  });

  it('opens its note by a double click, and centres nothing', async () => {
    await opened(corkboardOn(HUB));
    fireEvent.click(card('Spoke'), { detail: 1 });
    fireEvent.click(card('Spoke'), { detail: 2 });
    fireEvent.doubleClick(card('Spoke'));
    await wait(DOUBLE_CLICK_MS);
    expect(openNote).toHaveBeenCalledExactlyOnceWith('Work/Spoke.md', null);
    expect(openPage).not.toHaveBeenCalled();
  });

  it('opens its board elsewhere with Cmd held down, or with the middle button', async () => {
    await opened(corkboardOn(HUB));
    const spoke = corkboardOn('Work/Spoke.md');
    fireEvent.click(card('Spoke'), { detail: 1, metaKey: true });
    expect(openPage).toHaveBeenLastCalledWith(spoke, expect.objectContaining({ metaKey: true }));
    fireEvent(card('Spoke'), new MouseEvent('auxclick', { bubbles: true, button: 1 }));
    expect(openPage).toHaveBeenLastCalledWith(spoke, expect.objectContaining({ button: 1 }));
    await wait(DOUBLE_CLICK_MS);
    expect(openPage).toHaveBeenCalledTimes(2);
  });

  it('keeps the reach of its board when it is centred', async () => {
    await opened({ ...corkboardOn(HUB), depth: 2 });
    fireEvent.click(card('Rim'), { detail: 0 });
    expect(openPage).toHaveBeenCalledExactlyOnceWith({ ...corkboardOn('Work/Rim.md'), depth: 2 }, null);
  });
});

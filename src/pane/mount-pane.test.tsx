// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { UnusableDailyError } from '../daily/todays-daily';
import { BATCH_DELAY_MS, LiveIndex } from '../live-index/live-index';
import { NO_OWN_SETTINGS, type OwnSettings } from '../settings/own-settings';
import { readVaultSettings } from '../settings/vault-settings';
import { FakeVault } from '../testing/fake-vault';
import { tempVault } from '../testing/temp-vault';
import { mountPane, type MountedPane } from './mount-pane';
import { paneMessagesFor } from './messages';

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
const openNote = vi.fn();
const openTodaysDaily = vi.fn<() => Promise<void>>();
const readCreations = vi.fn<() => Promise<Map<string, number>>>();

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  openNote.mockReset();
  openTodaysDaily.mockReset().mockResolvedValue();
  readCreations.mockReset().mockResolvedValue(new Map([['2026-12-01', 7]]));
  own = NO_OWN_SETTINGS;
  const vaultDir = tempVault({ '.obsidian/daily-notes.json': JSON.stringify({ folder: 'Journal' }) });
  vault = new FakeVault(NOTES);
  liveIndex = new LiveIndex({
    vault,
    readSettings: () => readVaultSettings(vaultDir, { configDir: '.obsidian', locale: 'en', own }),
  });
  vault.onEvent((event) => liveIndex.record(event));
  host = document.body.appendChild(document.createElement('div'));
  act(() => {
    pane = mountPane(host, { css: CSS, liveIndex, language: 'en', openNote, openTodaysDaily, readCreations });
  });
});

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

  it("shows the site's cards once the vault is read, without the question", async () => {
    own = { ...NO_OWN_SETTINGS, shelves: [{ folder: 'Home', label: 'At home' }] };
    await rebuild();
    for (const card of ['DAILY · 12/16/2026', '3 ORPHANS', 'ON THE PILE', 'MOST CITED', 'AT HOME']) {
      expect(drawn().getByText(card)).toBeTruthy();
    }
    expect(drawn().getByText(/LOAN CARD/)).toBeTruthy();
    expect(drawn().getByTitle('7 notes created in December 2026')).toBeTruthy();
    expect(drawn().getByText(/ON THIS DAY/)).toBeTruthy();
    expect(drawn().getByText('2 backlinks')).toBeTruthy();
    expect(drawn().queryByText(/QUESTION CARD/)).toBeNull();
    expect(drawn().queryByRole('alert')).toBeNull();
  });

  it('follows the vault', async () => {
    await rebuild();
    vault.write('Fresh.md', '');
    await settled();
    expect(drawn().getByRole('link', { name: /Fresh/ })).toBeTruthy();
    expect(drawn().getByText('4 ORPHANS')).toBeTruthy();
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

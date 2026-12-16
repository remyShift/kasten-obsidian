// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { resolveSettings } from '@/settings/settings';
import { readObsidianSettings } from '@/settings/obsidian-settings';
import { LiveIndex } from '../live-index/live-index';
import { DEFAULT_CONFIG } from '../settings/vault-settings';
import { FakeVault } from '../testing/fake-vault';
import { paneMessagesFor } from './messages';
import { mountPane, type MountedPane } from './mount-pane';

const NO_FOLDER = '/no/such/vault';
const CSS = '.card { color: red }';
const en = paneMessagesFor('en');

let vault: FakeVault;
let liveIndex: LiveIndex;
let host: HTMLElement;
let pane: MountedPane;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vault = new FakeVault({ 'Work/First.md': '', 'Work/Second.md': '', 'Home/Third.md': '' });
  liveIndex = new LiveIndex({
    vault,
    readSettings: async () =>
      resolveSettings({ ...DEFAULT_CONFIG, vaultDir: NO_FOLDER }, NO_FOLDER, await readObsidianSettings(NO_FOLDER)),
  });
  host = document.body.appendChild(document.createElement('div'));
  act(() => {
    pane = mountPane(host, { css: CSS, liveIndex, messages: en });
  });
});

afterEach(() => {
  act(() => pane.unmount());
  host.remove();
  liveIndex.close();
});

function drawn() {
  const page = host.shadowRoot?.querySelector<HTMLElement>('.kasten-page');
  if (!page) throw new Error('The pane drew nothing');
  return within(page);
}

const itemsOf = (heading: string) =>
  within(drawn().getByRole('region', { name: heading }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('the pane', () => {
  it('draws in a shadow root, with its stylesheet', () => {
    expect(host.shadowRoot?.querySelector('style')?.textContent).toBe(CSS);
    expect(screen.queryByText(en.reading)).toBeNull();
    expect(drawn().getByText(en.reading)).toBeTruthy();
  });

  it('shows the notes of the vault once it is read, the last changed first', async () => {
    await act(() => liveIndex.rebuild());
    expect(drawn().getByText('3 notes')).toBeTruthy();
    expect(itemsOf(en.lastChanged)).toEqual(['Third', 'Second', 'First']);
    expect(itemsOf(en.drawers)).toEqual(['Work2', 'Home1']);
    expect(drawn().queryByRole('alert')).toBeNull();
  });

  it('says when the index stopped following the vault, keeps it shown, and rebuilds it on demand', async () => {
    await act(() => liveIndex.rebuild());
    vault.readingError = new Error('disk unplugged');
    await act(() => liveIndex.rebuild());
    const alert = drawn().getByRole('alert');
    expect(alert.textContent).toContain(en.outdated);
    expect(alert.textContent).toContain('disk unplugged');
    expect(drawn().getByText('3 notes')).toBeTruthy();

    vault.readingError = null;
    vault.write('Fourth.md', '');
    await userEvent.click(drawn().getByRole('button', { name: en.rebuildIndex }));
    await act(() => liveIndex.idle());
    expect(drawn().queryByRole('alert')).toBeNull();
    expect(drawn().getByText('4 notes')).toBeTruthy();
  });

  it('says when the vault could not be read at all', async () => {
    vault.readingError = new Error('disk unplugged');
    await act(() => liveIndex.rebuild());
    expect(drawn().getByRole('alert').textContent).toContain(en.unreadable);
    expect(drawn().queryByText(en.reading)).toBeNull();
  });

  it('takes the light or the dark theme', () => {
    pane.setTheme('dark');
    expect(host.dataset.theme).toBe('dark');
    pane.setTheme('light');
    expect(host.dataset.theme).toBe('light');
  });
});

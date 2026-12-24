import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noteHref } from '../pane/links';
import { NO_OWN_SETTINGS } from '../settings/own-settings';
import { readVaultSettings } from '../settings/vault-settings';
import { FakeVault } from '../testing/fake-vault';
import { vaultAccess } from '../vault-access/vault-access';
import { cardFiling } from './card-filing';

const TEMPLATE = '---\ncreated: {{date:DD-MM-YYYY}}\n---\n# {{title}}\n';

beforeEach(() => void vi.useFakeTimers({ now: new Date('2026-12-24T09:05'), toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

function drawer({ notes = {}, folder = 'Inbox' }: { notes?: Record<string, string>; folder?: string } = {}) {
  const files = new FakeVault({ 'Templates/Capture.md': TEMPLATE, ...notes });
  const own = { ...NO_OWN_SETTINGS };
  const readSettings = () => readVaultSettings(() => Promise.resolve(null), { locale: 'en', own });
  return { files, own, file: cardFiling({ vault: vaultAccess(files), readSettings, folder: () => folder }) };
}

describe('a card', () => {
  it('becomes a note of the folder, with its text and nothing else, and says where it is', async () => {
    const { files, file } = drawer();
    const path = 'Inbox/Why cards.md';
    expect(await file({ title: 'Why cards?', text: 'They move.\n' })).toEqual({ ok: true, path, href: noteHref(path) });
    expect(files.contents[path]).toBe('They move.\n');
  });

  it('starts from the template chosen just before, though the vault was not read again since', async () => {
    const { files, own, file } = drawer();
    own.captureTemplate = 'Templates/Capture';
    await file({ title: 'Why cards?', text: 'They move.' });
    expect(files.contents['Inbox/Why cards.md']).toBe('---\ncreated: 24-12-2026\n---\n# Why cards\n\nThey move.');
  });

  it('goes at the top of the vault when that is where Obsidian puts new notes', async () => {
    expect(await drawer({ folder: '/' }).file({ title: 'Top', text: '' })).toMatchObject({ ok: true, path: 'Top.md' });
  });

  it('never replaces a note, and needs a title that makes a name', async () => {
    const { files, file } = drawer({ notes: { 'Inbox/Taken.md': 'Mine.' } });
    expect(await file({ title: 'taken', text: 'x' })).toEqual({ ok: false, refused: 'exists' });
    expect(await file({ title: ' ?? ', text: 'x' })).toEqual({ ok: false, refused: 'invalid-title' });
    expect(files.contents['Inbox/Taken.md']).toBe('Mine.');
  });
});

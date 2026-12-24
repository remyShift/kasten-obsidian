import { describe, expect, it } from 'vitest';
import { InvalidNotePathError, NoteExistsError } from '@/authoring/vault-access';
import { FakeVault } from '../testing/fake-vault';
import { vaultAccess } from '../vault-access/vault-access';
import { fileCard, type Card, type CardFiling } from './file-card';

const TEMPLATE = '---\ncreated: {{date}}\n---\n# {{title}}\n\nAt {{time}}, a {{date:dddd}}.\n';
const FORMATS = { dateFormat: 'DD-MM-YYYY', timeFormat: 'HH:mm' };

function drawer(
  notes: Record<string, string> = {},
  { captureTemplate = null as string | null, folder = 'Inbox' } = {},
) {
  const files = new FakeVault({ 'Templates/Capture.md': TEMPLATE, ...notes });
  const filing: CardFiling = {
    vault: vaultAccess(files),
    settings: { captureTemplate, templateFormats: FORMATS, locale: 'en' },
    folderFor: () => folder,
    now: new Date('2026-12-24T09:05'),
  };
  return { files, file: (card: Card) => fileCard(card, filing) };
}

describe('a card', () => {
  it('becomes a note with its text and nothing else, without a template', async () => {
    const { files, file } = drawer();
    expect(await file({ title: 'Why cards?', text: 'They move.\n' })).toBe('Inbox/Why cards.md');
    expect(files.contents['Inbox/Why cards.md']).toBe('They move.\n');
  });

  it.each(['Templates/Capture', 'Templates/Capture.md'])(
    'starts from the template %s, then has its text',
    async (path) => {
      const { files, file } = drawer({}, { captureTemplate: path });
      await file({ title: 'Why cards?', text: 'They move.' });
      expect(files.contents['Inbox/Why cards.md']).toBe(
        '---\ncreated: 24-12-2026\n---\n# Why cards\n\nAt 09:05, a Thursday.\n\nThey move.',
      );
    },
  );

  it('is the template alone when it has no text', async () => {
    const { files, file } = drawer({}, { captureTemplate: 'Templates/Capture' });
    await file({ title: 'Later', text: ' ' });
    expect(files.contents['Inbox/Later.md']).toBe('---\ncreated: 24-12-2026\n---\n# Later\n\nAt 09:05, a Thursday.\n');
  });

  it('is filed all the same once its template is gone', async () => {
    const { files, file } = drawer({}, { captureTemplate: 'Templates/Gone' });
    await file({ title: 'Kept', text: 'Text.' });
    expect(files.contents['Inbox/Kept.md']).toBe('Text.');
  });

  it('goes at the top of the vault when told to', async () => {
    expect(await drawer({}, { folder: '/' }).file({ title: 'Top', text: '' })).toBe('Top.md');
  });

  it('never replaces a note, and needs a title that makes a name', async () => {
    const { files, file } = drawer({ 'Inbox/Taken.md': 'Mine.' });
    await expect(file({ title: 'taken', text: 'x' })).rejects.toThrow(NoteExistsError);
    await expect(file({ title: ' ?? ', text: 'x' })).rejects.toThrow(InvalidNotePathError);
    expect(files.contents['Inbox/Taken.md']).toBe('Mine.');
  });
});

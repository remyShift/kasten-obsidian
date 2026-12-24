import { describe, expect, it } from 'vitest';
import { InvalidNotePathError, NoteEncodingError, NoteExistsError, NoteNotFoundError } from '@/authoring/vault-access';
import { FakeVault } from '../testing/fake-vault';
import { vaultAccess } from './vault-access';

const BYTE_ORDER_MARK = '\uFEFF';
const DECOMPOSED = 'Ideas/De\u0301ja\u0300 vu.md';
const COMPOSED = DECOMPOSED.normalize('NFC');

describe('a note read', () => {
  it('comes without its byte order mark, by the name the index gives it or whatever its case', async () => {
    const vault = vaultAccess(new FakeVault({ 'Work/Plan.md': `${BYTE_ORDER_MARK}---\n---\n`, [DECOMPOSED]: 'seen' }));
    expect(await vault.readNote('Work/Plan.md')).toBe('---\n---\n');
    expect(await vault.readNote('work/plan.md')).toBe('---\n---\n');
    expect(await vault.readNote(COMPOSED)).toBe('seen');
  });

  it('is null when it is missing or cannot be read', async () => {
    const files = new FakeVault({ 'Locked.md': 'secret' });
    files.unreadable.add('Locked.md');
    expect(await vaultAccess(files).readNote('Locked.md')).toBeNull();
    expect(await vaultAccess(files).readNote('Gone.md')).toBeNull();
  });

  it('is the one spelled as asked when two names differ by their case', async () => {
    const vault = vaultAccess(new FakeVault({ 'plan.md': 'lower', 'Plan.md': 'upper' }));
    expect(await vault.readNote('Plan.md')).toBe('upper');
  });
});

describe('a note read to be edited', () => {
  it('comes without its byte order mark', async () => {
    const vault = vaultAccess(new FakeVault({ 'Work/Plan.md': `${BYTE_ORDER_MARK}text` }));
    expect(await vault.readForEdit('work/plan.md')).toBe('text');
  });

  it('is refused as a change would be, when it is missing or is no UTF-8', async () => {
    const vault = vaultAccess(new FakeVault({ 'Latin.md': 'd\uFFFDj\uFFFD vu' }));
    await expect(vault.readForEdit('Gone.md')).rejects.toBeInstanceOf(NoteNotFoundError);
    await expect(vault.readForEdit('Latin.md')).rejects.toBeInstanceOf(NoteEncodingError);
  });
});

describe('a note changed', () => {
  it('keeps its byte order mark on disk, out of sight of the change', async () => {
    const files = new FakeVault({ 'Note.md': `${BYTE_ORDER_MARK}---\nstatus: To do\n---\n` });
    await vaultAccess(files).changeNote('Note.md', (text) => {
      expect(text.startsWith('---')).toBe(true);
      return text.replace('To do', 'Done');
    });
    expect(files.contents['Note.md']).toBe(`${BYTE_ORDER_MARK}---\nstatus: Done\n---\n`);
  });

  it('is found by the name the index gives it', async () => {
    const files = new FakeVault({ [DECOMPOSED]: 'before' });
    await vaultAccess(files).changeNote(COMPOSED, () => 'after');
    expect(files.contents).toEqual({ [DECOMPOSED]: 'after' });
  });

  it('is left as it was when the change fails, and the caller gets the same error', async () => {
    const files = new FakeVault({ 'Note.md': 'before' });
    const refusal = new Error('changed meanwhile');
    const change = () => {
      throw refusal;
    };
    await expect(vaultAccess(files).changeNote('Note.md', change)).rejects.toBe(refusal);
    expect(files.contents['Note.md']).toBe('before');
  });

  it('is refused when Obsidian could not read it as UTF-8', async () => {
    const files = new FakeVault({ 'Latin.md': 'd\uFFFDj\uFFFD vu' });
    await expect(vaultAccess(files).changeNote('Latin.md', () => '')).rejects.toBeInstanceOf(NoteEncodingError);
    expect(files.contents['Latin.md']).toBe('d\uFFFDj\uFFFD vu');
  });

  it('is refused when it is missing', async () => {
    const changing = vaultAccess(new FakeVault()).changeNote('Gone.md', () => '');
    await expect(changing).rejects.toBeInstanceOf(NoteNotFoundError);
  });
});

describe('a note or a Bases file created', () => {
  it('goes into the folders already there, as they are spelled, and the missing ones', async () => {
    const files = new FakeVault({ 'projects/Old/Old.md': '' });
    const vault = vaultAccess(files);
    expect(await vault.createNote('Projects/New/Tasks/First.md', 'Hello')).toBe('projects/New/Tasks/First.md');
    expect(await vault.createBase('Projects/new/New.base', 'views:')).toBe('projects/New/New.base');
    expect(files.contents['projects/New/Tasks/First.md']).toBe('Hello');
    expect(files.contents['projects/New/New.base']).toBe('views:');
    expect(files.folders()).toEqual(['projects', 'projects/Old', 'projects/New', 'projects/New/Tasks']);
  });

  it('is refused when its name is taken, whatever the case, and nothing is written', async () => {
    const files = new FakeVault({ 'Work/Plan.md': 'mine' });
    await expect(vaultAccess(files).createNote('work/PLAN.md', '')).rejects.toBeInstanceOf(NoteExistsError);
    expect(files.contents).toEqual({ 'Work/Plan.md': 'mine' });
  });

  it.each(['../Outside.md', '/etc/Note.md', '.obsidian/Note.md', 'Work/.hidden/Note.md'])(
    'is refused out of the visible folders of the vault: %s',
    async (path) => {
      const files = new FakeVault({}, ['Work']);
      await expect(vaultAccess(files).createNote(path, '')).rejects.toBeInstanceOf(InvalidNotePathError);
      expect([files.files(), files.folders()]).toEqual([[], ['Work']]);
    },
  );
});

describe('a path looked for', () => {
  it('is a file or a folder, as the vault spells it', async () => {
    const vault = vaultAccess(new FakeVault({ 'Work/Plan.md': '' }, ['Empty']));
    expect(await vault.findPath('work/plan.md')).toBe('Work/Plan.md');
    expect(await vault.findPath('WORK')).toBe('Work');
    expect(await vault.findPath('empty')).toBe('Empty');
    expect(await vault.findPath('Elsewhere')).toBeNull();
  });
});

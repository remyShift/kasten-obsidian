import { describe, expect, it } from 'vitest';
import { settingsMessagesFor } from './messages';
import { readOwnSettings } from './own-settings';

const en = settingsMessagesFor('en');
const read = (saved: unknown) => readOwnSettings(saved, en);

describe('the settings kept in data.json', () => {
  it('are all empty the first time', () => {
    expect(read(null)).toEqual({ settings: { drawers: [], excludedFolders: [], shelves: [] }, refused: [] });
  });

  it('are taken as they were saved, their folders written as the index writes them', () => {
    const saved = {
      drawers: [
        { folder: '/Work/', label: ' Work ' },
        { folder: 'Home', label: 'At home', key: 'H' },
      ],
      excludedFolders: ['Archive/2025'.normalize('NFD'), 'Privé'.normalize('NFD')],
      shelves: [
        { folder: 'To publish', label: 'Posts', dateFormat: 'DD-MM-YYYY' },
        { folder: 'Ideas', label: 'Ideas' },
      ],
    };
    expect(read(saved)).toEqual({
      settings: {
        drawers: [
          { folder: 'Work', label: 'Work' },
          { folder: 'Home', label: 'At home', key: 'H' },
        ],
        excludedFolders: ['Archive/2025', 'Privé'.normalize('NFC')],
        shelves: [
          { folder: 'To publish', label: 'Posts', dateFormat: 'DD-MM-YYYY' },
          { folder: 'Ideas', label: 'Ideas' },
        ],
      },
      refused: [],
    });
  });

  it.each([
    ['a list that is not one', { drawers: 'auto' }, `drawers: ${en.notAList}`],
    ['an entry that is not one', { shelves: ['Ideas'] }, `shelves, 1: ${en.notAnEntry}`],
    ['an entry without a folder', { drawers: [{ label: 'Work' }] }, `drawers, 1: ${en.noFolder}`],
    ['an empty folder', { excludedFolders: [' / '] }, `excludedFolders, 1: ${en.noFolder}`],
    [
      'a folder out of the vault',
      { excludedFolders: ['../Other'] },
      `excludedFolders, 1: ${en.notInVault('../Other')}`,
    ],
    ['a hidden folder', { drawers: [{ folder: '.git', label: 'Git' }] }, `drawers, 1: ${en.notInVault('.git')}`],
    ['a drawer without a name', { drawers: [{ folder: 'Work', label: '' }] }, `drawers, 1: ${en.noLabel}`],
    ['a letter of two', { drawers: [{ folder: 'Work', label: 'Work', key: 'Wo' }] }, `drawers, 1: ${en.oneLetter}`],
    [
      'a date format that holds no date',
      { shelves: [{ folder: 'Ideas', label: 'Ideas', dateFormat: '[soon]' }] },
      `shelves, 1: ${en.notADateFormat('[soon]')}`,
    ],
  ])('refuse %s, and say why', (_, saved, reason) => {
    expect(read(saved)).toEqual({
      settings: { drawers: [], excludedFolders: [], shelves: [] },
      refused: [reason],
    });
  });

  it('keep the good entries beside a refused one', () => {
    const { settings, refused } = read({
      drawers: [
        { folder: 'Work', label: 'Work' },
        { folder: 'Work', label: 'Again' },
        { folder: 'Home', label: 'Work' },
      ],
      excludedFolders: ['Archive'],
    });
    expect(settings.drawers).toEqual([{ folder: 'Work', label: 'Work' }]);
    expect(settings.excludedFolders).toEqual(['Archive']);
    expect(refused).toEqual([`drawers, 2: ${en.alreadyListed('Work')}`, `drawers, 3: ${en.labelTaken('Work')}`]);
  });
});

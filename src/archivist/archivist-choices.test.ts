import { describe, expect, it, vi } from 'vitest';
import { settingsMessagesFor } from '../settings/messages';
import { RefusedSetting, valueOrRefusal } from '../settings/setting-rules';
import { FakeDevice } from '../testing/device';
import {
  ArchivistChoicesStore,
  archivistSettings,
  NO_ARCHIVIST_CHOICES,
  withArchivistChoice,
} from './archivist-choices';

const en = settingsMessagesFor('en');
const reasonAgainst = (key: string, value: unknown) => {
  const outcome = valueOrRefusal(() => withArchivistChoice(NO_ARCHIVIST_CHOICES, key as 'localUrl', value));
  return outcome instanceof RefusedSetting ? outcome.reasonIn(en) : null;
};

describe('what the user chose for the archivist', () => {
  it('starts nothing and sends nothing until something is chosen', () => {
    expect(archivistSettings(NO_ARCHIVIST_CHOICES)).toEqual({
      archivist: { defaultMode: 'search', local: null, claude: null, instructions: '' },
      semanticSearch: null,
    });
  });

  it('gives Kasten the settings of its config, with its defaults for what is left empty', () => {
    const choices = {
      ...NO_ARCHIVIST_CHOICES,
      ...{ defaultMode: 'claude' as const, instructions: 'Be brief.' },
      ...{ localUrl: 'http://127.0.0.1:11434/v1/chat/completions', localModel: 'qwen3:8b' },
      ...{ localOptions: '{ "reasoning_effort": "none" }', claudeCommand: '/opt/bin/claude' },
      ...{ searchCommand: '/usr/bin/python3', searchArguments: '-m\nmy search\n\n', searchTool: 'search_vault' },
    };
    expect(archivistSettings(choices)).toEqual({
      archivist: {
        defaultMode: 'claude',
        instructions: 'Be brief.',
        local: {
          url: 'http://127.0.0.1:11434/v1/chat/completions',
          model: 'qwen3:8b',
          options: { reasoning_effort: 'none' },
        },
        claude: { model: 'sonnet', command: '/opt/bin/claude' },
      },
      semanticSearch: {
        command: '/usr/bin/python3',
        args: ['-m', 'my search'],
        tool: 'search_vault',
        queryArgument: 'query',
        limitArgument: 'limit',
      },
    });
  });

  it('answers by a search when the mode chosen first is not set up', () => {
    const choices = { ...NO_ARCHIVIST_CHOICES, defaultMode: 'local' as const };
    expect(archivistSettings(choices).archivist.defaultMode).toBe('search');
  });

  it('searches by meaning only once the program and its tool are both known', () => {
    expect(archivistSettings({ ...NO_ARCHIVIST_CHOICES, searchCommand: '/bin/search' }).semanticSearch).toBeNull();
    expect(archivistSettings({ ...NO_ARCHIVIST_CHOICES, searchTool: 'search' }).semanticSearch).toBeNull();
  });

  it.each([
    ['localUrl', 'localhost:11434', en.notAnAddress],
    ['localUrl', 'file:///etc/hosts', en.notAnAddress],
    ['localOptions', '["none"]', en.notAnObject],
    ['localOptions', '{ temperature', en.notAnObject],
    ['claudeCommand', 'claude', en.notAFullPath],
    ['searchCommand', './search', en.notAFullPath],
    ['defaultMode', 'oracle', en.notAChoice],
  ])('refuses what cannot work, and says why: %s, %s', (key, value, reason) => {
    expect(reasonAgainst(key, value)).toBe(reason);
  });

  it('is kept on this computer, and told to whoever shows it', () => {
    const device = new FakeDevice();
    const store = new ArchivistChoicesStore(device);
    const changed = vi.fn();
    const leave = store.subscribe(changed);
    store.change({ ...store.choices, claudeCommand: '/opt/bin/claude' });
    expect(changed).toHaveBeenCalledOnce();
    leave();
    store.change({ ...store.choices, claudeModel: 'haiku' });
    expect(changed).toHaveBeenCalledOnce();
    expect(new ArchivistChoicesStore(device).choices).toEqual({
      ...NO_ARCHIVIST_CHOICES,
      claudeCommand: '/opt/bin/claude',
      claudeModel: 'haiku',
    });
  });

  it('leaves out a kept value that breaks a rule, and keeps the others', () => {
    const device = new FakeDevice();
    device.save('kasten-archivist', { claudeCommand: 'claude', claudeModel: 'opus', ofALaterVersion: true });
    expect(new ArchivistChoicesStore(device).choices).toEqual({ ...NO_ARCHIVIST_CHOICES, claudeModel: 'opus' });
  });
});

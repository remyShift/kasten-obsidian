import { beforeEach, describe, expect, it } from 'vitest';
import { ArchivistChoicesStore, NO_ARCHIVIST_CHOICES } from '../archivist/archivist-choices';
import { FakeDevice } from '../testing/device';
import { archivistGroup, chooseForArchivist, chosenForArchivist } from './archivist-group';
import { settingsMessagesFor } from './messages';

const en = settingsMessagesFor('en');

let choices: ArchivistChoicesStore;
beforeEach(() => {
  choices = new ArchivistChoicesStore(new FakeDevice());
});

/** What Obsidian does with a value typed in the field of this name: it keeps it, or shows the reason it gets. */
function typeIn(name: string, value: string): string | undefined {
  const item = archivistGroup({ choices, messages: en }).items.find((other) => other.name === name);
  if (!item || !('control' in item)) throw new Error(`No field named ${name}`);
  const { control } = item;
  const reason = 'validate' in control ? control.validate(value) : undefined;
  if (!reason) chooseForArchivist(choices, control.key, value);
  return reason;
}

describe('the settings of the archivist', () => {
  it('keep what is typed, and show it again', () => {
    expect(typeIn(en.defaultMode, 'claude')).toBeUndefined();
    expect(typeIn(en.claudeCommand, '/opt/bin/claude')).toBeUndefined();
    expect(typeIn(en.searchArguments, '-m\nsearch')).toBeUndefined();
    expect(choices.choices).toEqual({
      ...NO_ARCHIVIST_CHOICES,
      defaultMode: 'claude',
      claudeCommand: '/opt/bin/claude',
      searchArguments: '-m\nsearch',
    });
    expect(chosenForArchivist(choices, 'claudeCommand')).toBe('/opt/bin/claude');
    expect(chosenForArchivist(choices, 'projectsFolder')).toBeUndefined();
  });

  it('refuse what cannot work, say why, and keep the one before', () => {
    expect(typeIn(en.claudeCommand, 'claude')).toBe(en.notAFullPath);
    expect(typeIn(en.localUrl, 'localhost')).toBe(en.notAnAddress);
    expect(choices.choices).toEqual(NO_ARCHIVIST_CHOICES);
  });

  it('leave the settings of the others alone', () => {
    chooseForArchivist(choices, 'projectsFolder', 'Work');
    expect(choices.choices).toBe(NO_ARCHIVIST_CHOICES);
  });

  it('have a field for each choice', () => {
    const items = archivistGroup({ choices, messages: en }).items;
    const keys = items.flatMap((item) => ('control' in item ? [item.control.key] : []));
    expect(keys.toSorted()).toEqual(Object.keys(NO_ARCHIVIST_CHOICES).toSorted());
  });
});

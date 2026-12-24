import { describe, expect, it } from 'vitest';
import { GitProgram } from '../activity/git-program';
import { FakeDevice } from '../testing/device';
import { activityGroup, chooseForActivity, chosenForActivity } from './activity-group';
import { settingsMessagesFor } from './messages';

const en = settingsMessagesFor('en');

describe('the settings of the activity', () => {
  it('keep the whole path of git on this computer, and refuse its name alone or a path half typed', () => {
    const device = new FakeDevice();
    const gitProgram = new GitProgram(device);
    const control = activityGroup({ gitProgram, messages: en }).items[0]?.control;
    if (!control) throw new Error('No field');
    for (const typed of ['git', '/usr/bin/g', '/usr/bin/', '/usr/bin/legit'])
      expect(control.validate(typed)).toBe(en.notAFullPath);
    expect(control.validate('/usr/bin/git')).toBeUndefined();
    chooseForActivity(gitProgram, control.key, '/usr/bin/git');
    expect(chosenForActivity(gitProgram, control.key)).toBe('/usr/bin/git');
    expect([...device.kept.values()]).toEqual(['"/usr/bin/git"']);
    expect(control.validate('')).toBeUndefined();
  });

  it('leave the other fields to their own group', () => {
    const gitProgram = new GitProgram(new FakeDevice());
    chooseForActivity(gitProgram, 'claudeCommand', '/usr/bin/claude');
    expect(gitProgram.command).toBe('');
    expect(chosenForActivity(gitProgram, 'claudeCommand')).toBeUndefined();
  });
});

import type { GitProgram } from '../activity/git-program';
import type { SettingsMessages } from './messages';
import { programFrom, RefusedSetting, valueOrRefusal } from './setting-rules';

export interface ActivityGroupOptions {
  gitProgram: GitProgram;
  messages: SettingsMessages;
}

const KEY = 'gitCommand';

/** Where the days are counted from. It stays on this computer (docs/adr/0022). */
export function activityGroup({ messages }: ActivityGroupOptions) {
  const validate = (value: string) => {
    const checked = valueOrRefusal(() => programFrom(value));
    return checked instanceof RefusedSetting ? checked.reasonIn(messages) : undefined;
  };
  return {
    type: 'group' as const,
    heading: messages.activity,
    items: [
      {
        name: messages.gitCommand,
        desc: messages.gitCommandHint,
        control: { type: 'text' as const, key: KEY, placeholder: messages.gitCommandExample, validate },
      },
    ],
  };
}

/** What a field shows; undefined when the setting is another one. */
export const chosenForActivity = ({ command }: GitProgram, key: string): string | undefined =>
  key === KEY ? command : undefined;

/** Keeps what a field holds once it was found right. */
export function chooseForActivity(program: GitProgram, key: string, value: unknown): void {
  if (key === KEY) program.change(value);
}

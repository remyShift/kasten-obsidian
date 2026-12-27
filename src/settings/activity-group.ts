import { gitFrom, type GitProgram } from '../activity/git-program';
import type { SettingsMessages } from './messages';
import { RefusedSetting, valueOrRefusal } from './setting-rules';

export interface ActivityGroupOptions {
  gitProgram: GitProgram;
  messages: SettingsMessages;
}

const KEY = 'gitCommand';

export function activityGroup({ messages }: ActivityGroupOptions) {
  const validate = (value: string) => {
    const checked = valueOrRefusal(() => gitFrom(value));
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

export const chosenForActivity = ({ command }: GitProgram, key: string): string | undefined =>
  key === KEY ? command : undefined;

export function chooseForActivity(program: GitProgram, key: string, value: unknown): void {
  if (key === KEY) program.change(value);
}

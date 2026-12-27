import { GitHistory } from '../activity/git-history';
import { GitProgram } from '../activity/git-program';
import { FakeDevice } from './device';

export const noGit = () => new GitHistory({ program: new GitProgram(new FakeDevice()), vaultFolder: () => null });

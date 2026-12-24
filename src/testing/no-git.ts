import { GitHistory } from '../activity/git-history';
import { GitProgram } from '../activity/git-program';
import { FakeDevice } from './device';

/** For a vault whose user named no git: nothing is started, and the dates of the files count. */
export const noGit = () => new GitHistory({ program: new GitProgram(new FakeDevice()), vaultFolder: () => null });

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readGitHead } from '@/vault-index/activity';
import { LiveIndex } from '../live-index/live-index';
import { NO_OWN_SETTINGS } from '../settings/own-settings';
import { readVaultSettings } from '../settings/vault-settings';
import { FakeVault } from '../testing/fake-vault';
import { tempVault } from '../testing/temp-vault';
import { creationsReader } from './creations';

const A_MINUTE = 60_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

async function indexOf(vaultDir: string, notes: Record<string, string>) {
  const readSettings = () =>
    readVaultSettings(vaultDir, { configDir: '.obsidian', locale: 'en', own: NO_OWN_SETTINGS });
  const liveIndex = new LiveIndex({ vault: new FakeVault(notes), readSettings });
  await liveIndex.rebuild();
  const { index } = liveIndex.getSnapshot();
  if (!index) throw new Error('The index is empty');
  return index;
}

/** With an identity and a date of its own, whatever the machine's git says. */
function commit(vaultDir: string, note: string, day: string): void {
  writeFileSync(join(vaultDir, note), note);
  const date = `${day}T12:00:00Z`;
  const env = { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date, GIT_CONFIG_GLOBAL: '/dev/null' };
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', vaultDir, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      env,
    });
  git('init', '-q');
  git('add', '.');
  git('commit', '-q', '-m', note);
}

describe('the notes created each day', () => {
  it('come from the git history of the vault', async () => {
    const vaultDir = tempVault({});
    commit(vaultDir, 'A.md', '2026-03-02');
    const creations = await creationsReader()(await indexOf(vaultDir, { 'A.md': '', 'Not committed.md': '' }));
    expect(creations).toEqual(new Map([['2026-03-02', 1]]));
  });

  it('come from the dates of the files without a history', async () => {
    const creations = await creationsReader()(await indexOf(tempVault({}), { 'A.md': '', 'B.md': '' }));
    expect([...creations.values()]).toEqual([2]);
  });

  it('ask git at most once a minute, and follow a new commit after that', async () => {
    const vaultDir = tempVault({});
    commit(vaultDir, 'A.md', '2026-03-02');
    const index = await indexOf(vaultDir, { 'A.md': '' });
    const readHead = vi.fn(readGitHead);
    const read = creationsReader(readHead);
    await read(index);
    commit(vaultDir, 'B.md', '2026-04-03');
    await read(index);
    expect(readHead).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(A_MINUTE);
    expect(await read(index)).toEqual(
      new Map([
        ['2026-04-03', 1],
        ['2026-03-02', 1],
      ]),
    );
  });
});

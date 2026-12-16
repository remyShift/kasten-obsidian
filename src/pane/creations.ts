import { readGitCreations, readGitHead, readVaultCreations, type GitReaders } from '@/vault-index/activity';
import type { FilledIndex } from '../live-index/live-index';

/** Asking git where the history stands starts a program: once a minute is enough for a card that counts by month. */
const HEAD_KEPT_MS = 60_000;

/**
 * The notes created each day, for the loan card: from the vault's git history when it has one, else from the dates of
 * its files (Kasten's ADR 0026). Git is only read. Kasten keeps the history it read until the vault gets a new commit.
 */
export function creationsReader(
  readHead = readGitHead,
): (index: Pick<FilledIndex, 'db' | 'settings'>) => Promise<Map<string, number>> {
  let lastHead: { readAt: number; head: Promise<string> } | null = null;
  const git: GitReaders = {
    head: (vaultDir) => {
      if (!lastHead || Date.now() - lastHead.readAt >= HEAD_KEPT_MS)
        lastHead = { readAt: Date.now(), head: readHead(vaultDir) };
      return lastHead.head;
    },
    log: (vaultDir) => readGitCreations(vaultDir),
  };
  return ({ db, settings }) => readVaultCreations(db, settings, git);
}

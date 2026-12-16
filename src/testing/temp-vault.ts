import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** A vault on disk, in a folder of its own. */
export function tempVault(files: Record<string, string>): string {
  const vaultDir = mkdtempSync(join(tmpdir(), 'kasten-obsidian-vault-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(vaultDir, path)), { recursive: true });
    writeFileSync(join(vaultDir, path), content);
  }
  return vaultDir;
}

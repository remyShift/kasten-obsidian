import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync } from 'node:fs';
import { ROOT } from './paths.ts';

/**
 * Runs the specs in an Obsidian for Linux, in a container: no window opens on this machine (docs/adr/0014). What follows
 * `pnpm e2e` goes to Playwright.
 */

const IMAGE = 'kasten-e2e';
const CACHE = `${ROOT}/.cache-e2e`;
const CAPTURES = `${CACHE}/captures`;
const WRITABLE_BY_ALL = 0o777;
const [, , ...forPlaywright] = process.argv;

if (docker(['info'], 'ignore') !== 0) {
  console.error('Docker does not answer. Start it first, with `colima start` for instance.');
  process.exit(1);
}
// The container's user is not this machine's.
mkdirSync(CAPTURES, { recursive: true });
chmodSync(CAPTURES, WRITABLE_BY_ALL);
const built = docker(['build', '--quiet', '--tag', IMAGE, `${ROOT}/e2e/container`]);
process.exit(built === 0 ? docker([...run(), IMAGE, ...forPlaywright]) : built);

/** The repository is only read there: the copies of the test vault are in memory, and gone with the container. */
function run(): string[] {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return [
    ...['run', '--rm', '--init', '--shm-size=1g', '--env', `TZ=${timeZone}`],
    ...['--volume', `${ROOT}:/work:ro`, '--tmpfs', '/work/.cache-e2e:mode=1777'],
    ...['--volume', `${CAPTURES}:/captures`],
  ];
}

function docker(args: string[], stdio: 'ignore' | 'inherit' = 'inherit'): number {
  return spawnSync('docker', args, { stdio }).status ?? 1;
}

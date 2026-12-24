import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDevice } from '../testing/device';
import { GitHistory } from './git-history';
import { GitProgram } from './git-program';

const GIT = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();

let folder: string;
let vault: string;
let program: GitProgram;
let history: GitHistory;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'kasten-git-'));
  vault = join(folder, 'vault');
  mkdirSync(vault);
  program = new GitProgram(new FakeDevice());
  history = new GitHistory({ program, vaultFolder: () => vault });
});

afterEach(() => {
  history.close();
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true, force: true });
});

const git = (...args: string[]) => execFileSync(GIT, ['-C', vault, ...args], { stdio: 'pipe' });

function write(path: string, text: string) {
  mkdirSync(dirname(join(vault, path)), { recursive: true });
  writeFileSync(join(vault, path), text);
}

function commit(day: string) {
  git('add', '-A');
  const who = ['-c', 'user.name=Sam', '-c', 'user.email=sam@example.com', '-c', 'commit.gpgsign=false'];
  git(...who, 'commit', '-qm', 'Kept', `--date=${day}T12:00:00`);
}

function repository() {
  git('init', '-q');
  write('Work/Première.md', 'One.');
  write('Work/Second.md', 'Two, which is long enough to be known again once it has moved.');
  write('image.png', '');
  commit('2026-12-01');
  write('Work/Première.md', 'One, again.');
  renameSync(join(vault, 'Work/Second.md'), join(vault, 'Work/Moved.md'));
  commit('2026-12-03');
}

/** With a signature git would ask a program to check. */
function signLastCommit() {
  const [head = '', ...message] = git('cat-file', 'commit', 'HEAD').toString().split('\n\n');
  const signature = 'gpgsig -----BEGIN PGP SIGNATURE-----\n \n AAAA\n -----END PGP SIGNATURE-----';
  const input = `${head}\n${signature}\n\n${message.join('\n\n')}`;
  const signed = execFileSync(GIT, ['-C', vault, 'hash-object', '-t', 'commit', '-w', '--stdin'], { input });
  git('update-ref', 'HEAD', signed.toString().trim());
}

/** A program that leaves a trace each time it is started. */
function traced(script: string) {
  const [command, trace] = [join(folder, 'program'), join(folder, 'trace')];
  writeFileSync(command, `#!/bin/sh\necho "$@" >> "${trace}"\n${script}\n`);
  chmodSync(command, 0o755);
  return { command, starts: () => (existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n') : []) };
}

async function readWith(command: string) {
  program.change(command);
  await history.look();
  return history.getSnapshot();
}

describe("the vault's git history", () => {
  it('counts the notes changed and created each day, a moved one not twice', async () => {
    repository();
    const { days, problem } = await readWith(GIT);
    expect(problem).toBeNull();
    expect(days?.creations).toEqual(new Map([['2026-12-01', 2]]));
    // The former name of the moved note counts too, as on the site.
    expect(days?.activity).toEqual(
      new Map([
        ['2026-12-01', 2],
        ['2026-12-03', 3],
      ]),
    );
  });

  it('is that of the vault alone when the repository holds more', async () => {
    repository();
    vault = join(vault, 'Work');
    writeFileSync(join(vault, '../Outside.md'), '');
    commit('2026-12-05');
    expect((await readWith(GIT)).days?.creations).toEqual(new Map([['2026-12-01', 2]]));
  });

  it('starts nothing while no program is named', async () => {
    repository();
    const { starts } = traced(`exec "${GIT}" "$@"`);
    vi.stubEnv('PATH', folder);
    await history.look();
    await history.lookAgain();
    expect(starts()).toEqual([]);
    expect(history.getSnapshot()).toEqual({ days: null, problem: null });
  });

  it('is read by the program named, never by the git of the PATH', async () => {
    repository();
    const named = traced(`exec "${GIT}" "$@"`);
    mkdirSync(join(folder, 'bin'));
    writeFileSync(join(folder, 'bin/git'), `#!/bin/sh\necho found >> "${join(folder, 'found')}"\n`, { mode: 0o755 });
    vi.stubEnv('PATH', `${join(folder, 'bin')}:${process.env.PATH}`);
    expect((await readWith(named.command)).days).not.toBeNull();
    expect(named.starts()).toHaveLength(3);
    expect(existsSync(join(folder, 'found'))).toBe(false);
  });

  it('is read again after a commit only', async () => {
    repository();
    const { command, starts } = traced(`exec "${GIT}" "$@"`);
    await readWith(command);
    const readings = () => starts().filter((args) => args.includes(' log ')).length;
    expect(readings()).toBe(2);
    await Promise.all([history.look(), history.look()]);
    expect(readings()).toBe(2);
    write('Work/Third.md', '');
    commit('2026-12-04');
    await history.look();
    expect(readings()).toBe(4);
    expect(history.getSnapshot().days?.creations.get('2026-12-04')).toBe(1);
  });

  it('says why it cannot be read, and is asked for again when told to', async () => {
    write('Alone.md', '');
    vi.stubEnv('GIT_CEILING_DIRECTORIES', folder);
    const { days, problem } = await readWith(GIT);
    expect(days).toBeNull();
    expect(problem).toMatch(/not a git repository/);
    git('init', '-q');
    commit('2026-12-02');
    await history.lookAgain();
    expect(history.getSnapshot()).toMatchObject({ problem: null, days: { creations: new Map([['2026-12-02', 1]]) } });
  });

  it('is tried again even while the pane was already looking for a new commit', async () => {
    repository();
    const broken = join(folder, 'broken');
    writeFileSync(broken, '');
    const { command } = traced(`case "$*" in *" log "*) [ -e "${broken}" ] && exit 1;; esac\nexec "${GIT}" "$@"`);
    expect((await readWith(command)).problem).not.toBeNull();
    rmSync(broken);
    const looking = history.look();
    await history.lookAgain();
    await looking;
    expect(history.getSnapshot()).toMatchObject({ problem: null, days: { creations: new Map([['2026-12-01', 2]]) } });
  });

  it('is read again once its repository is back', async () => {
    repository();
    await readWith(GIT);
    renameSync(join(vault, '.git'), join(vault, '.away'));
    vi.stubEnv('GIT_CEILING_DIRECTORIES', folder);
    await history.look();
    expect(history.getSnapshot().days).toBeNull();
    renameSync(join(vault, '.away'), join(vault, '.git'));
    await history.look();
    expect(history.getSnapshot()).toMatchObject({ problem: null, days: { creations: new Map([['2026-12-01', 2]]) } });
  });

  it('starts nothing while a path is being typed', async () => {
    repository();
    const { command, starts } = traced('exit 0');
    program.change(command);
    program.change(GIT);
    await history.look();
    expect(starts()).toEqual([]);
    expect(history.getSnapshot().days).not.toBeNull();
  });

  it('says so when the program is not there', async () => {
    repository();
    expect((await readWith(join(folder, 'gone'))).problem).toMatch(/ENOENT/);
  });

  it('is forgotten once the program is, and stops with the plugin', async () => {
    repository();
    await readWith(GIT);
    program.change('');
    expect(history.getSnapshot()).toEqual({ days: null, problem: null });
    const slow = traced('exec sleep 20');
    program.change(slow.command);
    const asked = history.look();
    await vi.waitFor(() => expect(slow.starts()).not.toEqual([]));
    history.close();
    await asked;
    expect(history.getSnapshot()).toEqual({ days: null, problem: null });
  });

  it("starts none of the programs the repository's own settings name", async () => {
    repository();
    const { command, starts } = traced('exit 0');
    signLastCommit();
    for (const name of ['core.fsmonitor', 'core.pager', 'diff.external', 'gpg.program', 'core.sshCommand', 'pager.log'])
      git('config', name, command);
    git('config', 'log.showSignature', 'true');
    expect((await readWith(GIT)).days?.creations.size).toBe(1);
    expect(starts()).toEqual([]);
  });

  it('is that of the vault, whatever repository the environment names', async () => {
    repository();
    vi.stubEnv('GIT_DIR', join(folder, 'elsewhere'));
    expect((await readWith(GIT)).problem).toBeNull();
  });
});

describe('the program that reads it', () => {
  it('is kept on this computer, and named by its whole path', () => {
    const device = new FakeDevice();
    const chosen = new GitProgram(device);
    chosen.change(` ${GIT} `);
    expect(new GitProgram(device).command).toBe(GIT);
    expect(() => chosen.change('git')).toThrow();
    expect(chosen.command).toBe(GIT);
  });

  it('is none when what was kept is no whole path', () => {
    const device = new FakeDevice();
    device.save('kasten-git', 'git');
    expect(new GitProgram(device).command).toBe('');
  });
});

import { spawn, type ChildProcess } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect, type Browser, type Page } from '@playwright/test';
import type { App, Command, Hotkey, Plugin } from 'obsidian';

/** Parts of Obsidian outside its public API, which only these specs use. */
type DrivenApp = App & {
  plugins: {
    plugins: Record<string, Plugin | undefined>;
    setEnable: (enabled: boolean) => Promise<void>;
    loadManifests: () => Promise<void>;
    enablePluginAndSave: (id: string) => Promise<boolean>;
    disablePluginAndSave: (id: string) => Promise<void>;
  };
  commands: { executeCommandById: (id: string) => boolean; commands: Record<string, Command> };
  setting: { open: () => void; openTabById: (id: string) => void };
  hotkeyManager: { setHotkeys: (id: string, hotkeys: Hotkey[]) => void; bake: () => void };
  changeTheme: (theme: 'obsidian' | 'moonstone') => void;
};

declare global {
  var app: DrivenApp;
}

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CACHE = join(ROOT, '.cache-e2e');
const OBSIDIAN = process.env.OBSIDIAN_PATH ?? '/Applications/Obsidian.app/Contents/MacOS/Obsidian';
const STARTUP_MS = 60_000;
const QUIT_TIMEOUT_MS = 10_000;
/** Longer than the second Obsidian waits before it writes its list of plugins. */
const QUIET_MS = 2000;

export const CAPTURES = join(CACHE, 'captures');
export const TEST_VAULT = join(ROOT, 'e2e/vault');

export interface OpenedObsidian {
  page: Page;
  vaultDir: string;
  /** What the window logged as an error since it opened. */
  errors: string[];
  close: () => Promise<void>;
}

/** A fresh copy of a vault in `.cache-e2e/`: the original is never opened. */
export function copyVault(source: string, name: string): string {
  const vaultDir = join(CACHE, name);
  rmSync(vaultDir, { recursive: true, force: true });
  cpSync(source, vaultDir, { recursive: true });
  mkdirSync(CAPTURES, { recursive: true });
  return vaultDir;
}

/**
 * Opens a vault in a second Obsidian, with a profile made for this run and deleted after it. The user's own Obsidian,
 * its settings and its vaults are another profile, which this one never reads. Community plugins are turned on in
 * this profile only.
 */
export async function openObsidian(vaultDir: string): Promise<OpenedObsidian> {
  if (!existsSync(OBSIDIAN)) throw new Error(`No Obsidian at ${OBSIDIAN}: name it in OBSIDIAN_PATH`);
  const profile = mkdtempSync(join(tmpdir(), 'kasten-obsidian-profile-'));
  const vaults = { kastene2e0000000: { path: vaultDir, ts: Date.now(), open: true } };
  writeFileSync(join(profile, 'obsidian.json'), JSON.stringify({ updateDisabled: true, vaults }));
  // Port 0 lets Chromium pick a free one, which it writes in the profile.
  const process_ = spawn(OBSIDIAN, [`--user-data-dir=${profile}`, '--remote-debugging-port=0'], { stdio: 'ignore' });
  let browser: Browser | undefined;
  const close = async () => {
    await stopped(process_);
    await browser?.close().catch(() => {});
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  try {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${await debuggingPort(profile)}`);
    const page = await vaultWindow(browser);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.stack ?? String(error)));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    return { page, vaultDir, errors, close };
  } catch (error) {
    await close();
    throw error;
  }
}

/**
 * Installs the built plugin and turns it on. Obsidian is already open: a vault that came with a plugin would make it
 * ask whether to trust the vault's author.
 */
export async function installPlugin({ page, vaultDir }: OpenedObsidian): Promise<void> {
  cpSync(join(ROOT, 'dist'), join(vaultDir, '.obsidian/plugins/kasten'), { recursive: true });
  await page.evaluate(async () => {
    await app.plugins.setEnable(true);
    await app.plugins.loadManifests();
    await app.plugins.enablePluginAndSave('kasten');
  });
}

/** Loads the window again, once Obsidian saved its layout with `tab` in it and its list of plugins: it writes both late. */
export async function restartOnceSaved(obsidian: OpenedObsidian, tab: string): Promise<void> {
  const { vaultDir } = obsidian;
  const saved = (name: string) => {
    const path = join(vaultDir, '.obsidian', name);
    return existsSync(path) ? readFileSync(path, 'utf8') : '';
  };
  await expect.poll(() => saved('community-plugins.json')).toContain('"kasten"');
  await expect.poll(() => saved('workspace.json')).toContain(tab);
  await restart(obsidian);
}

/**
 * Loads the window again, once Obsidian has left its own files alone for a moment: one it was writing would stay empty,
 * and the plugins or the settings it holds with it.
 */
export async function restart({ page, vaultDir }: OpenedObsidian): Promise<void> {
  const config = join(vaultDir, '.obsidian');
  // A write may still be to come: the quiet counts from here, however old the last write is.
  const askedAt = Date.now();
  const lastWriteMs = () =>
    Math.max(
      askedAt,
      ...readdirSync(config).map((name) => statSync(join(config, name), { throwIfNoEntry: false })?.mtimeMs ?? 0),
    );
  await expect.poll(() => Date.now() - lastWriteMs()).toBeGreaterThan(QUIET_MS);
  await page.reload();
  await page.waitForFunction(() => globalThis.app?.workspace?.layoutReady === true);
}

/**
 * Back, from a note to the page of Kasten it was opened from. Obsidian ignores it while the tab is still opening the
 * note, which the specs are quick enough to meet: it is asked again until the tab is back.
 */
export async function backToPane(page: Page): Promise<void> {
  const typeAfterBack = () =>
    page.evaluate(() => {
      const type = app.workspace.getMostRecentLeaf()?.view.getViewType();
      if (type !== 'kasten-desk') app.commands.executeCommandById('app:go-back');
      return type;
    });
  await expect.poll(typeAfterBack).toBe('kasten-desk');
}

/** Obsidian opens its settings in a window of their own. */
export async function openSettings(page: Page): Promise<Page> {
  const opened = page.context().waitForEvent('page');
  await page.evaluate(() => {
    app.setting.open();
    app.setting.openTabById('kasten');
  });
  const settings = await opened;
  await settings.waitForLoadState();
  return settings;
}

async function debuggingPort(profile: string): Promise<string> {
  return eventually('Obsidian did not open its debugging port', () => {
    const file = join(profile, 'DevToolsActivePort');
    return existsSync(file) ? readFileSync(file, 'utf8').split('\n')[0] : undefined;
  });
}

function vaultWindow(browser: Browser): Promise<Page> {
  return eventually('The vault window did not open', async () => {
    for (const page of browser.contexts().flatMap((context) => context.pages())) {
      const isReady = await page.evaluate(() => globalThis.app?.workspace?.layoutReady === true).catch(() => false);
      if (isReady) return page;
    }
    return undefined;
  });
}

async function eventually<Result>(
  failure: string,
  attempt: () => Promise<Result | undefined> | Result | undefined,
): Promise<Result> {
  const deadline = Date.now() + STARTUP_MS;
  while (Date.now() < deadline) {
    const result = await attempt();
    if (result !== undefined && result !== '') return result;
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error(failure);
}

/** In CI, Obsidian has twice not quit when asked, all its specs passed: past a delay, it is ended by force. */
function stopped(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((done) => {
    const forced = setTimeout(() => {
      console.warn('Obsidian did not quit when asked: ended by force.');
      child.kill('SIGKILL');
    }, QUIT_TIMEOUT_MS);
    child.once('exit', () => {
      clearTimeout(forced);
      done();
    });
    child.kill();
  });
}

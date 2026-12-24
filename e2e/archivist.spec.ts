import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  backToPane,
  CAPTURES,
  copyVault,
  installPlugin,
  openObsidian,
  openSettings,
  restartOnceSaved,
  TEST_VAULT,
  type OpenedObsidian,
} from './testUtils/obsidian';

/** The archivist, with programs of `e2e/programs/` in the place of `claude` and of a search server. */
test.describe.configure({ mode: 'serial' });

let obsidian: OpenedObsidian;
let page: Page;

test.beforeAll(async () => {
  const vault = copyVault(TEST_VAULT, 'archivist');
  writeFileSync(
    join(vault, '.obsidian/app.json'),
    JSON.stringify({ newFileLocation: 'folder', newFileFolderPath: 'Ideas' }),
  );
  obsidian = await openObsidian(vault);
  ({ page } = obsidian);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await installPlugin(obsidian);
});

test.afterAll(async () => {
  await obsidian?.close();
});

const program = (name: string) => join(import.meta.dirname, 'programs', name);
const command = (id: string) => page.evaluate((name) => app.commands.executeCommandById(name), id);
const pane = () => page.locator('.kasten-host');
const answer = () => pane().locator('.note-prose');
const question = () => pane().getByLabel('Your question');
const ask = () => pane().getByRole('button', { name: 'Ask', exact: true }).click();
const sources = () => pane().getByRole('region', { name: 'SOURCES' });
const asked = () => pane().getByRole('region', { name: 'ALREADY ASKED' }).getByRole('link');
const tabState = () => page.evaluate(() => app.workspace.getLeavesOfType('kasten-desk')[0]!.getViewState().state);
const capture = (name: string) => page.screenshot({ path: join(CAPTURES, `${name}.png`) });

/** The settings, in the window of their own Obsidian opens. */
/** As the settings keep them on this computer, then Obsidian opened again. */
async function setUp(choices: Record<string, string>) {
  await page.evaluate((changed) => {
    const kept = app.loadLocalStorage('kasten-archivist') as object;
    app.saveLocalStorage('kasten-archivist', { ...kept, ...changed });
  }, choices);
  await restartOnceSaved(obsidian, 'kasten-desk');
}

/** A server that speaks as llama.cpp and Ollama do, and lets in the pages of this origin. */
async function modelServer(origin: string | null) {
  const server = createServer((request, response) => {
    if (origin) response.setHeader('access-control-allow-origin', origin);
    response.setHeader('access-control-allow-headers', 'content-type');
    if (request.method === 'OPTIONS') return response.end();
    response.setHeader('content-type', 'text/event-stream');
    for (const content of ['Paul Otlet', ' did.'])
      response.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`);
    return response.end('data: [DONE]\n\n');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/v1/chat/completions`, close: () => void server.close() };
}

const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

test('a question of the desk waits on the page of the archivist, then finds notes and starts nothing', async () => {
  await command('kasten:open-desk');
  const card = pane().locator('form').filter({ hasText: 'QUESTION CARD' });
  await expect(card).toBeVisible();
  await capture('desk-question');
  await card.getByRole('textbox').fill('Who made the Mundaneum?');
  await card.getByRole('textbox').press('Enter');
  await expect(question()).toHaveValue('Who made the Mundaneum?');
  await expect(question()).toBeFocused();
  await expect(pane().getByRole('radio')).toHaveCount(1);
  await expect(asked()).toHaveCount(0);
  await ask();
  await expect(sources().getByRole('link', { name: /Mundaneum/ })).toBeVisible();
  await expect(asked()).toHaveCount(1);
});

test('the tab keeps the answer: Back from one of its notes finds it again', async () => {
  await sources()
    .getByRole('link', { name: /Mundaneum/ })
    .click();
  await expect.poll(() => page.evaluate(() => app.workspace.getActiveFile()?.basename)).toBe('Mundaneum');
  await backToPane(page);
  await expect(question()).toHaveValue('Who made the Mundaneum?');
  await expect(sources().getByRole('link', { name: /Mundaneum/ })).toBeVisible();
  expect(await tabState()).toMatchObject({ page: 'archivist', answer: expect.any(Number) });
});

test('the settings of the archivist stay out of the vault, and refuse a program without its path', async () => {
  const settings = await openSettings(page);
  const row = (name: string) =>
    settings.locator('.setting-item').filter({ has: settings.getByText(name, { exact: true }) });
  await settings.setViewportSize({ width: 900, height: 1500 });
  const group = settings.locator('.setting-group').filter({ hasText: 'These settings stay on this computer' });
  await group.screenshot({ path: join(CAPTURES, 'settings-archivist.png') });
  // Obsidian checks a field once it is left.
  const fill = async (value: string) => {
    await row("Claude's program").getByRole('textbox').fill(value);
    await row("Claude's program").getByRole('textbox').blur();
  };
  const reason = row("Claude's program").getByText('It takes the whole path of the program');
  await fill('claude');
  await expect(reason).toBeVisible();
  await fill(program('fake-claude.mjs'));
  await expect(reason).toBeHidden();
  await row('Who answers').getByRole('combobox').selectOption('claude');
  await settings.close();
  await expect(pane().getByRole('radio', { name: 'Claude' })).toBeVisible();
  const saved = join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json');
  expect(existsSync(saved) ? readFileSync(saved, 'utf8') : '').not.toContain('claude');
});

test('Claude answers with a link to its note, which the tab comes back to', async () => {
  await command('kasten:ask-archivist');
  await expect(question()).toBeFocused();
  await expect(question()).toHaveValue('');
  await page.keyboard.type('Who made the Mundaneum?');
  await expect(pane().getByRole('radio', { name: 'Claude' })).toBeChecked();
  await page.keyboard.press('Enter');
  await expect(answer()).toContainText('See Mundaneum:');
  await expect(pane().getByRole('button', { name: 'Turn it into a card' })).toBeVisible();
  await capture('archivist');
  await answer().getByRole('link', { name: 'Mundaneum' }).click();
  await expect.poll(() => page.evaluate(() => app.workspace.getActiveFile()?.basename)).toBe('Mundaneum');
  await backToPane(page);
  await expect(answer()).toContainText('See Mundaneum:');
});

test('a draft becomes a note where Obsidian puts new ones, once it was read over', async () => {
  await pane().getByRole('button', { name: 'Turn it into a card' }).click();
  await pane().getByLabel('Card title').fill('The Mundaneum');
  const note = join(obsidian.vaultDir, 'Ideas/The Mundaneum.md');
  expect(existsSync(note)).toBe(false);
  await pane().getByRole('button', { name: 'File it' }).click();
  await expect(pane().getByText('Card filed:')).toBeVisible();
  expect(readFileSync(note, 'utf8')).toContain('See **[[Mundaneum]]**:');
  await pane().getByRole('link', { name: 'Ideas/The Mundaneum.md' }).click();
  await expect.poll(() => page.evaluate(() => app.workspace.getActiveFile()?.path)).toBe('Ideas/The Mundaneum.md');
  await backToPane(page);
});

test('a draft goes in the captures folder, from the capture template, once the settings name them', async () => {
  await page.evaluate(async () => {
    await app.vault.createFolder('Inbox');
    await app.vault.create('Templates/Capture.md', '---\nfrom: {{title}}\n---\nFiled at {{time:[noon]}}.\n');
  });
  const settings = await openSettings(page);
  const field = (name: string) =>
    settings.locator('.setting-item').filter({ has: settings.getByText(name, { exact: true }) });
  await field('Captures folder').locator('input').fill('Inbox');
  await field('Capture template').locator('.combobox-button').click();
  await settings.keyboard.type('Templates/Capture');
  await expect(settings.locator('.suggestion-item').first()).toHaveText('Templates/Capture');
  await settings.keyboard.press('Enter');
  const kept = join(obsidian.vaultDir, '.obsidian/plugins/kasten/data.json');
  await expect(() => expect(readFileSync(kept, 'utf8')).toContain('Templates/Capture')).toPass();
  await settings.close();
  // The settings reach the archivist with the index, once the typing has settled.
  await page.waitForTimeout(1_500);

  await pane().getByRole('button', { name: 'Turn it into a card' }).click();
  await pane().getByLabel('Card title').fill('From the template');
  await pane().getByRole('button', { name: 'File it' }).click();
  await expect(pane().getByRole('link', { name: 'Inbox/From the template.md' })).toBeVisible();
  const note = readFileSync(join(obsidian.vaultDir, 'Inbox/From the template.md'), 'utf8');
  expect(note).toMatch(
    /^---\nfrom: From the template\n---\nFiled at noon\.\n\nIt is in your cards\. See \*\*\[\[Mundaneum\]\]\*\*:/,
  );
});

test('an answer opens again from the list while a newer question has none', async () => {
  await expect(answer()).toContainText('See Mundaneum:');
  await question().fill('FAKE_SLOW Mundaneum');
  await ask();
  await expect.poll(tabState).toMatchObject({ page: 'archivist', question: 'FAKE_SLOW Mundaneum' });
  await pane().getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(answer()).not.toContainText('See Mundaneum:');
  await asked().first().click();
  await expect(question()).toHaveValue('Who made the Mundaneum?');
  await expect(answer()).toContainText('See Mundaneum:');
});

test('nothing in an answer runs or loads', async () => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await command('kasten:ask-archivist');
  await question().fill('FAKE_UNSAFE Mundaneum');
  await ask();
  await expect(answer()).toContainText('ranByTheAnswer');
  await expect(answer()).toContainText('leak');
  await expect(answer().locator('img')).toHaveCount(0);
  expect(await page.evaluate(() => 'ranByTheAnswer' in globalThis)).toBe(false);
  expect(requests.filter((url) => url.includes('attacker.example'))).toEqual([]);
});

test('a model on this computer answers when its server lets Obsidian in', async () => {
  const [open, closed] = await Promise.all([modelServer('app://obsidian.md'), modelServer(null)]);
  await setUp({ localUrl: open.url, localModel: 'any' });
  await command('kasten:ask-archivist');
  await question().fill('Who made the Mundaneum?');
  await pane().getByRole('radio', { name: 'Local model' }).check();
  await ask();
  await expect(answer()).toHaveText('Paul Otlet did.');
  await setUp({ localUrl: closed.url });
  await command('kasten:ask-archivist');
  await question().fill('Who made the Mundaneum?');
  await pane().getByRole('radio', { name: 'Local model' }).check();
  await ask();
  await expect(pane().getByText("The archivist couldn't answer:")).toBeVisible();
  await capture('archivist-refused');
  open.close();
  closed.close();
});

test('a search by meaning finds what the words of the question do not', async () => {
  await setUp({
    searchCommand: program('fake-search.mjs'),
    searchArguments: 'Recipes/Onion soup.md',
    searchTool: 'any',
    defaultMode: 'search',
  });
  await expect(asked()).toHaveCount(4);
  await command('kasten:ask-archivist');
  await question().fill('something warm for the evening');
  await ask();
  await expect(sources().getByRole('link', { name: /Onion soup/ })).toBeVisible();
});

test('what the archivist started stops with the plugin', async () => {
  await command('kasten:open-desk');
  await command('kasten:ask-archivist');
  await question().fill('FAKE_WHERE FAKE_SLOW Mundaneum');
  await pane().getByRole('radio', { name: 'Claude' }).check();
  await ask();
  await expect(answer()).toContainText('"process":');
  const { process: pid } = JSON.parse((await answer().textContent()) ?? '') as { process: number };
  expect(isRunning(pid)).toBe(true);
  await page.evaluate(() => app.plugins.disablePluginAndSave('kasten'));
  await expect.poll(() => isRunning(pid)).toBe(false);
  // The server that does not let Obsidian in.
  expect(obsidian.errors.filter((error) => !/net::ERR_FAILED|CORS policy/.test(error))).toEqual([]);
});

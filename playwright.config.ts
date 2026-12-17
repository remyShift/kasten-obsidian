import { defineConfig } from '@playwright/test';

/** Both projects open a second Obsidian on this machine (e2e/testUtils/obsidian.ts), one at a time. They never run in CI. */
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  projects: [
    { name: 'plugin', testMatch: ['plugin.spec.ts', 'board.spec.ts', 'panel.spec.ts'] },
    { name: 'measure', testMatch: 'measure.spec.ts' },
  ],
});

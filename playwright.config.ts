import { defineConfig } from '@playwright/test';

/**
 * Both projects open a second Obsidian (e2e/testUtils/obsidian.ts), one at a time. `plugin` runs in a container, here and
 * in CI (docs/adr/0014); `measure` runs on this machine only, where its figures mean something.
 */
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  projects: [
    {
      name: 'plugin',
      testMatch: [
        'plugin.spec.ts',
        'corkboard.spec.ts',
        'reading-pages.spec.ts',
        'board.spec.ts',
        'panel.spec.ts',
        'panel-text.spec.ts',
        'archivist.spec.ts',
        'dates.spec.ts',
        'tabs.spec.ts',
        'commands.spec.ts',
        'vault-settings.spec.ts',
        'language.spec.ts',
        'dailies.spec.ts',
        'new-card.spec.ts',
        'plugin-pages.spec.ts',
        'activity.spec.ts',
      ],
    },
    { name: 'measure', testMatch: 'measure.spec.ts' },
  ],
});

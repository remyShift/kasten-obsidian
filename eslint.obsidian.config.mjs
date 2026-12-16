import obsidianmd from 'eslint-plugin-obsidianmd';
import { defineConfig, globalIgnores } from 'eslint/config';

// The rules of the review each release gets in Obsidian's directory, run with no warning allowed (docs/adr/0007). Kept
// apart from eslint.config.mjs: they look at the files the review looks at, package.json included, and at no other.

/** What the review turns on over the plugin's recommended rules, from Obsidian's `obsidian-workflows` action. */
const SCANNER_RULES = Object.fromEntries(
  [
    'commands/no-command-in-command-id',
    'commands/no-plugin-id-in-command-id',
    'settings-tab/no-manual-html-headings',
    'settings-tab/no-problematic-settings-headings',
    'sample-names',
    'no-sample-code',
    'platform',
    'no-plugin-as-component',
    'detach-leaves',
    'no-static-styles-assignment',
    'no-view-references-in-plugin',
    'no-unsupported-api',
  ].map((rule) => [`obsidianmd/${rule}`, 'error']),
);

/** Two things the review reports and this version of the plugin lets through: it checks with an older one. */
const SEEN_BY_THE_REVIEW_ONLY = [
  {
    selector: "CallExpression[callee.property.name='createElement']",
    message: "The review wants Obsidian's createEl: let React draw the element instead (docs/adr/0001).",
  },
  {
    selector: "TSQualifiedName[left.name='globalThis']",
    message: 'The review refuses globalThis, in types too: import the other type under another name.',
  },
];

export default defineConfig([
  // The names the review leaves out, from the FAQ of Obsidian's directory, and what Git does not follow.
  globalIgnores([
    '**/*.{test,tests,spec,specs}.*',
    '**/{test,tests,__tests__,testUtils,e2e-tests,mocks,__mocks__}/**',
    '**/*.{cjs,mjs,cts,mts}',
    '**/{dist,build,scripts,docs}/**',
    '**/vite*',
    '.cache-e2e/**',
    '.claude/**',
    '.pnpm-store/**',
  ]),
  { languageOptions: { parserOptions: { projectService: true } } },
  ...obsidianmd.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      ...SCANNER_RULES,
      'no-restricted-syntax': ['error', ...SEEN_BY_THE_REVIEW_ONLY],
      // TypeScript knows the names already, and the scanner turns these two off.
      'no-undef': 'off',
      'import/no-unresolved': 'off',
      'obsidianmd/ui/sentence-case': 'off',
    },
  },
  {
    files: ['package.json'],
    rules: {
      // moment is what Obsidian itself hands to plugins: the tests compare the plugin's dates to it.
      'depend/ban-dependencies': ['error', { presets: ['native', 'microutilities', 'preferred'], allowed: ['moment'] }],
    },
  },
]);

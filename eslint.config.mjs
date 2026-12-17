import eslintComments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import reactHooks from 'eslint-plugin-react-hooks';
import sonarjs from 'eslint-plugin-sonarjs';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

// The clean code rules of Kasten's eslint.config.mjs (its ADR 0011), without a baseline: nothing here predates them.

const TEST_AND_TOOLING_FILES = ['**/*.test.ts', '**/*.test.tsx', 'e2e/**', 'test/**', '**/*.config.*'];

// Inline callbacks are left out: a library dictates their signature (`onOpenChange(open: boolean)`).
const NAMED_FUNCTION =
  ':matches(FunctionDeclaration, MethodDefinition > FunctionExpression, Property[method=true] > FunctionExpression, ' +
  'VariableDeclarator > ArrowFunctionExpression, VariableDeclarator > FunctionExpression, PropertyDefinition > ArrowFunctionExpression)';
// Names the code declares; object keys, destructuring and inline callbacks often follow a shape set
// outside the code (`{ data }`, `.then((data) => ...)`).
const CATCH_ALL_NAME = '/^(data|info|manager|helper|util|utils|tmp|temp|obj)$/i';
const DECLARED_NAME =
  ':matches(VariableDeclarator > Identifier.id, FunctionDeclaration > Identifier.id, ClassDeclaration > Identifier.id, ' +
  'PropertyDefinition > Identifier.key, CatchClause > Identifier.param, ImportDefaultSpecifier > Identifier.local)';

const FLAG_ARGUMENT_MESSAGE =
  'Flag argument: the function does two things, split it into two functions with explicit names.';
const CATCH_ALL_NAME_MESSAGE =
  'Catch-all name: name what the value is in this context (data, info, manager, utils... say nothing).';
const MUTATING_SORT_MESSAGE = 'sort() and reverse() mutate the array in place: use toSorted() or toReversed().';

const cleanCodeRules = {
  'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }],
  'max-params': ['error', 3],
  'max-depth': ['error', 2],
  'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
  'no-nested-ternary': 'error',
  'sonarjs/cognitive-complexity': ['error', 15],

  'id-length': ['error', { min: 2, exceptions: ['_'], properties: 'never' }],

  '@typescript-eslint/no-magic-numbers': [
    'error',
    {
      ignore: [-1, 0, 1, 100],
      ignoreArrayIndexes: true,
      ignoreDefaultValues: true,
      ignoreClassFieldInitialValues: true,
      ignoreEnums: true,
      ignoreNumericLiteralTypes: true,
      ignoreReadonlyClassProperties: true,
      ignoreTypeIndexes: true,
    },
  ],
  'sonarjs/no-duplicate-string': 'error',
  'sonarjs/no-identical-functions': 'error',

  '@typescript-eslint/no-unused-vars': 'error',
  'sonarjs/no-dead-store': 'error',
  'sonarjs/no-commented-code': 'error',

  'no-param-reassign': ['error', { props: true }],
  'no-new-wrappers': 'error',
  'no-restricted-syntax': [
    'error',
    {
      selector: `${NAMED_FUNCTION} > Identifier.params[typeAnnotation.typeAnnotation.type='TSBooleanKeyword']`,
      message: FLAG_ARGUMENT_MESSAGE,
    },
    {
      selector: `${NAMED_FUNCTION} > AssignmentPattern.params[right.raw=/^(true|false)$/]`,
      message: FLAG_ARGUMENT_MESSAGE,
    },
    {
      selector: `${DECLARED_NAME}[name=${CATCH_ALL_NAME}]`,
      message: CATCH_ALL_NAME_MESSAGE,
    },
    {
      selector: `${NAMED_FUNCTION} > Identifier.params[name=${CATCH_ALL_NAME}]`,
      message: CATCH_ALL_NAME_MESSAGE,
    },
    {
      selector: 'CallExpression[callee.property.name=/^(sort|reverse)$/]',
      message: MUTATING_SORT_MESSAGE,
    },
  ],

  '@eslint-community/eslint-comments/require-description': 'error',
};

const ONE_FOLDER_TOUCHES_OBSIDIAN = {
  'no-restricted-imports': [
    'error',
    {
      paths: [
        {
          name: 'obsidian',
          message: 'Only src/obsidian/ touches the Obsidian API, so the rest is tested without it (docs/adr/0001).',
        },
      ],
      patterns: [
        {
          regex: '/obsidian/',
          message: 'What imports src/obsidian/ touches the Obsidian API too: take it as an argument (docs/adr/0001).',
        },
      ],
    },
  ],
};

export default defineConfig([
  globalIgnores(['dist/**', '.cache-e2e/**']),
  ...tseslint.configs.recommended,
  reactHooks.configs.flat['recommended-latest'],
  eslintComments.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    plugins: { sonarjs },
    rules: cleanCodeRules,
  },
  { files: ['src/**'], ignores: ['src/main.ts', 'src/obsidian/**'], rules: ONE_FOLDER_TOUCHES_OBSIDIAN },
  {
    files: TEST_AND_TOOLING_FILES,
    rules: {
      'max-lines-per-function': 'off',
      'max-lines': 'off',
      '@typescript-eslint/no-magic-numbers': 'off',
      'sonarjs/no-duplicate-string': 'off',
    },
  },
]);

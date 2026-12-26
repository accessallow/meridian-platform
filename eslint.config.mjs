// @ts-check
import js from '@eslint/js';
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import angular from 'angular-eslint';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const STORAGE_MESSAGE =
  'Feature code must not use browser storage directly. Persist through the platform StorageService (@meridian/core).';
const storageApis = ['localStorage', 'sessionStorage', 'indexedDB'];

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/out-tsc/',
    '**/coverage/',
    '**/.angular/',
    'playwright-report/',
    'test-results/',
    'tools/boundaries/fixtures/',
    // The Brain Book is a standalone page, not an Angular template.
    'docs/brain-book/**/*.html',
    // So are the Decision Atlas and the Field Guide.
    'docs/adr-atlas/**/*.html',
    'docs/guide-atlas/**/*.html',
    // And so is the project's website.
    'site/**/*.html',
  ]),
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  {
    // Every eslint-disable comment must say why (e.g. a justified `any`).
    extends: [comments.recommended],
    rules: { '@eslint-community/eslint-comments/require-description': 'error' },
  },
  {
    files: ['**/*.ts'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['playwright.config.ts'],
          defaultProject: 'e2e/tsconfig.json',
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      '@angular-eslint/prefer-inject': 'error',
      '@angular-eslint/prefer-signals': 'error',
      '@angular-eslint/prefer-standalone': 'error',
      'no-restricted-globals': [
        'error',
        ...storageApis.map((name) => ({ name, message: STORAGE_MESSAGE })),
      ],
      'no-restricted-properties': [
        'error',
        ...['window', 'globalThis', 'self'].flatMap((object) =>
          storageApis.map((property) => ({ object, property, message: STORAGE_MESSAGE })),
        ),
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@angular/core',
              importNames: ['NgModule'],
              message: 'Meridian uses standalone APIs only. Do not declare NgModules.',
            },
          ],
          patterns: [
            {
              group: ['@meridian/*/**', '@crm/*/**', '@mc/*/**'],
              message: 'Import a project only through its package name (its public-api.ts).',
            },
          ],
        },
      ],
      // OnPush (the Angular 22 default) and standalone are enforced by angular-eslint's
      // prefer-on-push-component-change-detection and prefer-standalone rules.
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
    },
  },
  {
    files: ['projects/platform/**/*.ts'],
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        [
          { type: 'element', prefix: 'mp', style: 'kebab-case' },
          { type: 'attribute', prefix: 'mp', style: 'camelCase' },
        ],
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'mp', style: 'camelCase' },
      ],
    },
  },
  {
    files: ['projects/crm/**/*.ts'],
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        [
          { type: 'element', prefix: 'crm', style: 'kebab-case' },
          { type: 'attribute', prefix: 'crm', style: 'camelCase' },
        ],
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'crm', style: 'camelCase' },
      ],
    },
  },
  {
    files: ['projects/mission/**/*.ts'],
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        [
          { type: 'element', prefix: 'mc', style: 'kebab-case' },
          { type: 'attribute', prefix: 'mc', style: 'camelCase' },
        ],
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'mc', style: 'camelCase' },
      ],
    },
  },
  {
    // The StorageService implementation is the one place allowed to touch browser storage.
    files: ['projects/platform/core/src/lib/storage/**/*.ts'],
    rules: { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {
      '@angular-eslint/template/prefer-control-flow': 'error',
      // mpIconButton's `label` input becomes its aria-label.
      '@angular-eslint/template/elements-content': ['error', { allowList: ['label'] }],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  prettier,
);

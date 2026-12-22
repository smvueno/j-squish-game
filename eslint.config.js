import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// Modules that must run headless in Node (bot, server checks): no DOM, no wall clock, no Math.random.
// `../sim/world` reaches into a sibling module; `../sim` and `../../data/x.json` are fine.
const DEEP_IMPORT = '^\\.\\./(?!\\.\\.)[^/]+/.+';

const headless = [
  'src/sim/**',
  'src/rng/**',
  'src/content/**',
  'src/settings/**',
  'src/goals/**',
  'src/rules/**',
  'src/powerups/**',
  'src/levelgen/**',
  'src/level/**',
  'src/bot/**',
  'src/endless/**',
  'src/progression/**',
  'src/trail/**',
  'src/daily/**',
  'src/text/**',
];

export default tseslint.config(
  {
    ignores: [
      'dist',
      'dist-site',
      'site',
      'dist-single',
      'dist-single-work',
      'node_modules',
      'coverage',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      'no-console': 'error',
      // A module is used only through its index.ts.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: DEEP_IMPORT, message: 'Import another module through its index only.' },
          ],
        },
      ],
    },
  },
  {
    files: headless,
    rules: {
      'no-restricted-globals': [
        'error',
        ...['window', 'document', 'navigator', 'performance', 'requestAnimationFrame'].map(
          (name) => ({ name, message: 'Headless module: no DOM or wall clock.' }),
        ),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded rng module.' },
        { object: 'Date', property: 'now', message: 'Headless module: no wall clock.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: ['pixi.js'],
          patterns: [
            { regex: DEEP_IMPORT, message: 'Import another module through its index only.' },
            {
              group: ['../render', '../ui', '../platform', '../feel', '../audio', '../app'],
              message: 'Headless modules never import view or platform code.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['*.js', '*.config.ts', 'tools/**/*.mjs'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    // Build scripts run in Node and report on the console.
    files: ['tools/**/*.mjs'],
    languageOptions: { globals: { Buffer: 'readonly', console: 'readonly', process: 'readonly' } },
    rules: { 'no-console': 'off' },
  },
);

import { defineConfig } from 'vitest/config';

// Timing tests run apart from the unit suite so a busy machine cannot make `npm test` flaky.
export default defineConfig({
  test: {
    include: ['tests/perf/**/*.test.ts'],
    environment: 'node',
    testTimeout: 120_000,
    setupFiles: ['tests/setup/no-stats.ts'],
  },
});

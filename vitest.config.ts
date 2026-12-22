import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'tests/publish/*.test.ts'],
    environment: 'node',
    setupFiles: ['tests/setup/no-stats.ts'],
  },
});

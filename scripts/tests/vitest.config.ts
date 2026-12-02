import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Loading ESLint/TypeScript may exceed five seconds on small Windows hosts.
    testTimeout: 30_000,
    include: ['scripts/tests/**/*.test.js'],
    maxWorkers: 2,
  },
});

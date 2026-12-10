import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./test/global-setup.ts'],
    fileParallelism: false, // tests share one test database
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});

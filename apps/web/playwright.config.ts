import { defineConfig } from '@playwright/test';
import { ORIGIN } from './test/harness.ts';

export default defineConfig({
  testDir: 'e2e',
  reporter: 'list',
  forbidOnly: !!process.env.CI,
  workers: 1,
  outputDir: 'test-results',
  globalSetup: './test/global-setup.ts',
  use: { baseURL: ORIGIN },
});

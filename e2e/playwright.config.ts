import { defineConfig, devices } from '@playwright/test';

// Needs the web build first: npm run build:web --workspace @suba/e2e
export default defineConfig({
  testDir: 'tests',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:8081', trace: 'retain-on-failure', ...devices['Pixel 7'] },
  webServer: { command: 'npx tsx server.ts', url: 'http://localhost:3000/health', reuseExistingServer: !process.env.CI, stdout: 'pipe' },
});

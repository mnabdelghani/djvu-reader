const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './test', testMatch: '*.spec.cjs', timeout: 60000, workers: 2,
  use: { baseURL: 'http://127.0.0.1:3177', browserName: 'chromium', headless: true,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {},
  },
  webServer: { command: 'node test/server.cjs', url: 'http://127.0.0.1:3177', reuseExistingServer: false },
});

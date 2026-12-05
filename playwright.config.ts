import { defineConfig, devices } from '@playwright/test';

// Locally, point CHROME_PATH at an installed Chrome and set PW_CHROMIUM_ONLY=1 if WebKit is not installed.
const chromePath = process.env['CHROME_PATH'];
const chromiumOnly = process.env['PW_CHROMIUM_ONLY'] === '1';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // Hosted CI runners render WebGL in software (SwiftShader) at a few frames a second, and their speed varies
  // about 2x from run to run (the e2e suite took 15 to 29 minutes). From Step 3 on, about a dozen Chromium
  // tests took 20 to 30 s there and the slowest runs cut them off at Playwright's default 30 s. They check
  // behaviour, not speed (speed has its own checks), so on CI each test gets 90 s. Locally the default stays.
  timeout: process.env['CI'] ? 90_000 : 30_000,
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          ...(chromePath ? { executablePath: chromePath } : {}),
          args: [
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
          ],
        },
      },
    },
    ...(chromiumOnly ? [] : [{ name: 'webkit', use: { ...devices['Desktop Safari'] } }]),
  ],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env['CI'],
    timeout: 60_000,
  },
});

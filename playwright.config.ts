import { defineConfig } from '@playwright/test';

const base = process.env.TEST_SITE_ROOT === '1' ? '/' : '/tree/';
const baseURL = 'http://127.0.0.1:4197' + base;

export default defineConfig({
  testDir: './tests',
  timeout: 35000,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL,
    viewport: { width: 1280, height: 800 },
    contextOptions: { reducedMotion: 'reduce' },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: {
      args: ['--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4197 --strictPort --base ' + base,
    url: baseURL,
    reuseExistingServer: false,
  },
});

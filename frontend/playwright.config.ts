import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

const python = resolve(
  '..',
  '.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
);

export default defineConfig({
  testDir: './tests/e2e',
  // A produção sintética (003) e o acesso da equipe (004) têm config própria; aqui só a prévia real.
  testIgnore: ['**/production/**', '**/access/**'],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    [
      'json',
      {
        outputFile: '../.sdd/specs/001-landing-institucional/e2e-results.json',
      },
    ],
  ],
  use: {
    baseURL: 'http://127.0.0.1:8765',
    browserName: 'chromium',
    screenshot: { mode: 'only-on-failure', fullPage: true },
    trace: 'retain-on-failure',
  },
  projects: [390, 768, 1440].map((width) => ({
    name: `width-${width}`,
    use: { viewport: { width, height: 960 } },
  })),
  webServer: {
    command: `"${python}" -m uvicorn app.main:app --app-dir ../backend --host 127.0.0.1 --port 8765`,
    url: 'http://127.0.0.1:8765/healthz',
    reuseExistingServer: false,
    env: {
      APP_STAGE: 'preview',
      PUBLIC_SITE_CONFIG: resolve('../content/belotti.preview.json'),
      STATIC_DIR: resolve('dist'),
    },
  },
});

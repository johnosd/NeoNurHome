import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';
import { siteDigest } from './scripts/approval-binding';

// Produção SINTÉTICA (003): conteúdo da prévia + IDs de medição fictícios + aviso de privacidade
// de teste, com aceite sintético vinculado por hash. Nunca usa IDs reais nem publica nada.
const python = resolve(
  '..',
  '.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
);
const workdir = resolve('..', '.test-tmp', 'e2e-production');
mkdirSync(workdir, { recursive: true });
const candidate = JSON.parse(
  readFileSync(resolve('..', 'content', 'belotti.preview.json'), 'utf8'),
);
candidate.site.measurement = {
  ga4Id: 'G-TEST1234',
  adsId: 'AW-123456789',
  adsConversionLabel: 'TestLabel_1',
};
candidate.site.privacy = {
  controller: 'Controlador sintético de teste',
  contact: 'contato@example.test',
  updatedOn: '2026-12-06',
  paragraphs: ['Aviso de privacidade sintético, apenas para testes automatizados.'],
};
candidate.approval = { confirmed: true, reference: 'approval.md' };
writeFileSync(resolve(workdir, 'site.json'), JSON.stringify(candidate));
writeFileSync(
  resolve(workdir, 'approval.md'),
  `Aceite sintético de teste\nsite-sha256: ${siteDigest(candidate.site)}\n`,
);

export default defineConfig({
  testDir: './tests/e2e/production',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    [
      'json',
      {
        outputFile: '../.sdd/specs/003-landing-seo-conversao/e2e-results.json',
      },
    ],
  ],
  use: {
    baseURL: 'http://127.0.0.1:8766',
    browserName: 'chromium',
    screenshot: { mode: 'only-on-failure', fullPage: true },
    trace: 'retain-on-failure',
  },
  projects: [390, 768, 1440].map((width) => ({
    name: `width-${width}`,
    use: { viewport: { width, height: 960 } },
  })),
  webServer: {
    command: `"${python}" -m uvicorn app.main:app --app-dir ../backend --host 127.0.0.1 --port 8766`,
    url: 'http://127.0.0.1:8766/healthz',
    reuseExistingServer: false,
    env: {
      APP_STAGE: 'production',
      PUBLIC_SITE_CONFIG: resolve(workdir, 'site.json'),
      STATIC_DIR: resolve('dist'),
    },
  },
});

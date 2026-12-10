import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

// E2E do acesso da equipe (004). Usa PostgreSQL local descartável (docker-compose.dev.yml) com
// contas FICTÍCIAS; o seed recusa servidores que não sejam locais. Um segundo servidor sem
// DATABASE_URL cobre o estado "acesso indisponível".
const python = resolve(
  '..',
  '.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
);
const seed = resolve('..', 'scripts', 'dev', 'seed-access-e2e.py');
const databaseUrl =
  process.env.E2E_DATABASE_URL ??
  'postgresql://neonur:neonur@127.0.0.1:55432/neonur_e2e';
const common = {
  APP_STAGE: 'preview',
  PUBLIC_SITE_CONFIG: resolve('../content/belotti.preview.json'),
  STATIC_DIR: resolve('dist'),
  PYTHONPATH: resolve('../backend'),
};
const loop = '--loop app.loop:selector_loop_factory';
// Porta do servidor com banco: 8767 por padrão; E2E_ACCESS_PORT se ela estiver ocupada.
const port = process.env.E2E_ACCESS_PORT ?? '8767';
const base = `http://127.0.0.1:${port}`;
// 006: anexos em pasta local descartável, fora de dist (o servidor recusa dentro do build).
const filesDir = resolve(tmpdir(), 'neonur-e2e-files');
// 007: o E2E nunca chama o serviço de CEP real; um falso local responde no formato do ViaCEP.
const fakeCep = resolve('..', 'scripts', 'dev', 'fake-cep.py');
const cepPort = process.env.E2E_CEP_PORT ?? '8769';

export default defineConfig({
  testDir: './tests/e2e/access',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    [
      'json',
      { outputFile: '../.sdd/specs/004-acesso-equipe/e2e-results.json' },
    ],
  ],
  use: {
    baseURL: base,
    browserName: 'chromium',
    screenshot: { mode: 'only-on-failure', fullPage: true },
    trace: 'retain-on-failure',
  },
  // Teste sem tag de largura roda nas três; com `at(...)` (support.ts), só nas larguras marcadas.
  projects: [390, 768, 1440].map((width) => ({
    name: `width-${width}`,
    use: { viewport: { width, height: 960 } },
    grep: [/^(?!.*@w\d+\b)/, new RegExp(`@w${width}\\b`)],
  })),
  webServer: [
    {
      command: `"${python}" "${fakeCep}" --port ${cepPort}`,
      url: `http://127.0.0.1:${cepPort}/healthz`,
      reuseExistingServer: false,
    },
    {
      // Prepara o banco (cria, migra, semeia) ANTES de subir o servidor, que recusa esquema velho.
      command: `"${python}" "${seed}" --url "${databaseUrl}" && "${python}" -m uvicorn app.main:app --app-dir ../backend ${loop} --host 127.0.0.1 --port ${port}`,
      url: `${base}/healthz`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...common,
        DATABASE_URL: databaseUrl,
        ACCESS_COOKIE_SECURE: 'false',
        ACCESS_ALLOWED_ORIGINS: base,
        ACCESS_PASSWORD_LOG_N: '4',
        FILES_STORAGE: 'local',
        FILES_LOCAL_DIR: filesDir,
        CEP_BASE_URL: `http://127.0.0.1:${cepPort}/ws`,
      },
    },
    {
      command: `"${python}" -m uvicorn app.main:app --app-dir ../backend --host 127.0.0.1 --port 8768`,
      url: 'http://127.0.0.1:8768/healthz',
      reuseExistingServer: false,
      env: { ...common, DATABASE_URL: '' },
    },
  ],
});

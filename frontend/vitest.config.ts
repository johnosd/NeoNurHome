import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    setupFiles: ['./tests/setup.ts'],
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    testTimeout: 20_000,
    // Reaproveita o worker entre arquivos (sem recriar o jsdom a cada um): o arranque era ~70% do
    // tempo da suíte. Exige que cada arquivo limpe o que muda (stubs, timers, storage, DOM).
    isolate: false,
  },
});

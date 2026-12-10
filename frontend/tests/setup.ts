import { configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// jsdom has no media engine. Fake only browser collaborators; real media is tested in E2E.
vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

// Com a suíte inteira em paralelo (18 arquivos em jsdom) o limite padrão de 1 s das esperas
// (findBy*, waitFor) estourava de forma intermitente. Teste que passa só às vezes não é aprovado.
configure({ asyncUtilTimeout: 8000 });

// Com `isolate: false` os arquivos dividem o mesmo jsdom: o armazenamento do navegador de um teste
// (ex.: a marca de entrada `neonur.entrada` gravada pelo login, 012) não pode vazar para outro.
afterEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

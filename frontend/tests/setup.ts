import { configure } from '@testing-library/react';
import { vi } from 'vitest';

// jsdom has no media engine. Fake only browser collaborators; real media is tested in E2E.
vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

// Com a suíte inteira em paralelo (18 arquivos em jsdom) o limite padrão de 1 s das esperas
// (findBy*, waitFor) estourava de forma intermitente. Teste que passa só às vezes não é aprovado.
configure({ asyncUtilTimeout: 8000 });

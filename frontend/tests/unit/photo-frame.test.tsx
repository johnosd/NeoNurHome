// Enquadramento da foto de identificação (pedido de 2026-12-22, protótipo `perfil-residente-pc`).

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FRAME_RATIO, frameCrop, frameImage } from '../../src/features/residents/photo';
import { PhotoFrameDialog } from '../../src/features/residents/PhotoFrameDialog';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('recorte (frações do quadrado-guia)', () => {
  it('imagem quadrada sem zoom: recorta o quadrado inteiro', () => {
    const crop = frameCrop(1000, 1000, { zoom: 1, x: 0, y: 0 });
    expect(crop.sx).toBeCloseTo(0);
    expect(crop.sy).toBeCloseTo(0);
    expect(crop.size).toBeCloseTo(1000);
  });

  it('zoom 2 recorta metade da imagem, no centro', () => {
    const crop = frameCrop(1000, 1000, { zoom: 2, x: 0, y: 0 });
    expect(crop.size).toBeCloseTo(500);
    expect(crop.sx).toBeCloseTo(250);
    expect(crop.sy).toBeCloseTo(250);
  });

  it('foto deitada: o quadrado usa a altura toda e começa no meio; arrastar até o fim chega à borda', () => {
    const centered = frameCrop(2000, 1000, { zoom: 1, x: 0, y: 0 });
    expect(centered.size).toBeCloseTo(1000);
    expect(centered.sx).toBeCloseTo(500);
    // arrastar a imagem para a direita mostra o lado esquerdo; o deslocamento é limitado
    const left = frameCrop(2000, 1000, { zoom: 1, x: 9, y: 0 });
    expect(left.sx).toBeCloseTo(0);
    const right = frameCrop(2000, 1000, { zoom: 1, x: -9, y: 0 });
    expect(right.sx + right.size).toBeCloseTo(2000);
  });

  it('a imagem sempre cobre o quadrado, qualquer zoom ou deslocamento', () => {
    for (const zoom of [0.2, 1, 1.7, 3, 9]) {
      for (const x of [-5, 0, 5]) {
        const shown = frameImage(800, 1200, { zoom, x, y: x });
        const edge = (1 - FRAME_RATIO) / 2;
        expect(shown.left).toBeLessThanOrEqual(edge + 1e-9);
        expect(shown.top).toBeLessThanOrEqual(edge + 1e-9);
        expect(shown.left + shown.width).toBeGreaterThanOrEqual(1 - edge - 1e-9);
        expect(shown.top + shown.height).toBeGreaterThanOrEqual(1 - edge - 1e-9);
      }
    }
  });
});

describe('janela "Enquadrar a foto"', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:foto');
    URL.revokeObjectURL = vi.fn();
  });

  const photo = () => new File(['x'], 'rosto.png', { type: 'image/png' });

  function loaded() {
    const image = document.querySelector('img.rs-frame-img') as HTMLImageElement;
    Object.defineProperty(image, 'naturalWidth', { value: 1200, configurable: true });
    Object.defineProperty(image, 'naturalHeight', { value: 900, configurable: true });
    fireEvent.load(image);
  }

  it('mostra o quadrado-guia e o círculo, e só libera "Usar esta foto" com a imagem lida', async () => {
    render(<PhotoFrameDialog file={photo()} onCancel={() => undefined} onConfirm={() => undefined} />);
    expect(screen.getByRole('heading', { name: 'Enquadrar a foto', hidden: true })).toBeTruthy();
    const use = screen.getByRole('button', { name: 'Usar esta foto', hidden: true }) as HTMLButtonElement;
    expect(use.disabled).toBe(true);
    loaded();
    await waitFor(() => expect(use.disabled).toBe(false));
  });

  it('Cancelar não envia nada', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<PhotoFrameDialog file={photo()} onCancel={onCancel} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar', hidden: true }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('o zoom e as setas movem a foto; sem recorte possível, devolve a foto escolhida', async () => {
    const original = photo();
    const onConfirm = vi.fn();
    render(<PhotoFrameDialog file={original} onCancel={() => undefined} onConfirm={onConfirm} />);
    loaded();
    const zoom = screen.getByLabelText('Zoom', { selector: 'input' }) as HTMLInputElement;
    fireEvent.change(zoom, { target: { value: '2' } });
    expect(zoom.value).toBe('2');
    const image = document.querySelector('img.rs-frame-img') as HTMLImageElement;
    const before = image.style.left;
    fireEvent.keyDown(screen.getByRole('group', { name: /Área de enquadramento/, hidden: true }), { key: 'ArrowLeft' });
    expect(image.style.left).not.toBe(before);
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta foto', hidden: true }));
    // jsdom não tem canvas: o recorte falha e a foto vai como foi escolhida (comportamento de antes)
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(original));
  });

  it('imagem ilegível: segue sem enquadrar, com a foto escolhida', () => {
    const original = photo();
    const onConfirm = vi.fn();
    render(<PhotoFrameDialog file={original} onCancel={() => undefined} onConfirm={onConfirm} />);
    fireEvent.error(document.querySelector('img.rs-frame-img') as HTMLImageElement);
    expect(onConfirm).toHaveBeenCalledWith(original);
  });
});

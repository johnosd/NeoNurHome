// Foto de identificação leve (research R7): lado maior 1024 px, JPEG 0,85, no navegador.
// Fotos da entrada e documentos vão como foram escolhidos.

import { MAX_IMAGE_BYTES } from './catalog';

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIDE = 1024;

export function imageProblem(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return 'Escolha uma foto JPG, PNG ou WebP.';
  if (file.size > MAX_IMAGE_BYTES) return 'A foto deve ter até 8 MB.';
  return null;
}

export async function shrinkPhoto(file: File): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file; // o servidor ainda confere tipo e tamanho
  }
}

// Enquadramento da foto de identificação (pedido de 2026-12-22, protótipo `perfil-residente-pc`).
// Tudo em frações do lado da área de enquadramento (1 = lado todo), para valer em qualquer tamanho
// de tela. O quadrado-guia (`FRAME_RATIO`) é o recorte; a imagem sempre o cobre.

export const FRAME_RATIO = 0.825;
export const FRAME_MAX_ZOOM = 3;

/** Só enquadra onde o navegador sabe recortar; sem isso a foto segue como foi escolhida. */
export function canFramePhoto(): boolean {
  return typeof createImageBitmap === 'function';
}

export type FrameState = { zoom: number; x: number; y: number };

/** Tamanho e posição da imagem na área de enquadramento, com o deslocamento já limitado. */
export function frameImage(naturalWidth: number, naturalHeight: number, state: FrameState) {
  const zoom = Math.min(FRAME_MAX_ZOOM, Math.max(1, state.zoom));
  const shortSide = Math.min(naturalWidth, naturalHeight);
  const width = (FRAME_RATIO * zoom * naturalWidth) / shortSide;
  const height = (FRAME_RATIO * zoom * naturalHeight) / shortSide;
  const limitX = (width - FRAME_RATIO) / 2;
  const limitY = (height - FRAME_RATIO) / 2;
  const x = Math.min(limitX, Math.max(-limitX, state.x));
  const y = Math.min(limitY, Math.max(-limitY, state.y));
  return { zoom, width, height, x, y, left: 0.5 + x - width / 2, top: 0.5 + y - height / 2 };
}

/** Recorte quadrado, em pixels da imagem original, que corresponde ao quadrado-guia. */
export function frameCrop(naturalWidth: number, naturalHeight: number, state: FrameState) {
  const shown = frameImage(naturalWidth, naturalHeight, state);
  const pixel = shown.width / naturalWidth; // fração da área por pixel da imagem
  const edge = (1 - FRAME_RATIO) / 2;
  return { sx: (edge - shown.left) / pixel, sy: (edge - shown.top) / pixel, size: FRAME_RATIO / pixel };
}

/** Recorta a foto no quadrado-guia (JPEG, até 1024 px de lado). `null`: o navegador não conseguiu. */
export async function cropPhoto(
  image: HTMLImageElement,
  state: FrameState,
): Promise<File | null> {
  try {
    const crop = frameCrop(image.naturalWidth, image.naturalHeight, state);
    const side = Math.max(1, Math.min(MAX_SIDE, Math.round(crop.size)));
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, crop.sx, crop.sy, crop.size, crop.size, 0, 0, side, side);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.9),
    );
    return blob ? new File([blob], 'foto-identificacao.jpg', { type: 'image/jpeg' }) : null;
  } catch {
    return null;
  }
}

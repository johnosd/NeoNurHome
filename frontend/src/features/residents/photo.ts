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

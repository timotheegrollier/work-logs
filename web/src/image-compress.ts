/** Côté le plus long d'une image envoyée au modèle : au-delà, les jetons coûtent sans gagner en lisibilité. */
export const MAX_IMAGE_SIDE = 1024;
/** Une image déjà légère et petite reste telle quelle : la réencoder abîmerait ses couleurs. */
const KEEP_BYTES = 400 * 1024;
const QUALITY = 0.8;

export function fitImageSize(width: number, height: number, maxSide = MAX_IMAGE_SIDE): { width: number; height: number } {
  const side = Math.max(width, height);
  if (!Number.isFinite(side) || side <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, maxSide / side);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Réduit une image avant son envoi : 1 024 px de côté au plus, WebP qualité
 * 0,8. Le navigateur d'Electron sait le faire ; sans canvas ni décodeur, le
 * fichier d'origine repart inchangé plutôt que de perdre la pièce.
 */
export async function compressChatImage(file: File, size: { width: number; height: number }): Promise<File> {
  if (file.size <= KEEP_BYTES && Math.max(size.width, size.height) <= MAX_IMAGE_SIDE) return file;
  if (typeof createImageBitmap !== 'function') return file;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const target = fitImageSize(bitmap.width, bitmap.height);
    if (!target.width || !target.height) return file;
    // Le booléen sert aussi au rendu : `instanceof OffscreenCanvas` jetterait sur
    // les navigateurs qui n’ont que le canvas classique.
    const offscreen = typeof OffscreenCanvas === 'function';
    const canvas = offscreen
      ? new OffscreenCanvas(target.width, target.height)
      : Object.assign(document.createElement('canvas'), target);
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, target.width, target.height);
    const blob = offscreen
      ? await (canvas as OffscreenCanvas).convertToBlob({ type: 'image/webp', quality: QUALITY }).catch(() => null)
      : await new Promise<Blob | null>((resolve) => (canvas as HTMLCanvasElement).toBlob(resolve, 'image/webp', QUALITY));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name, { type: blob.type || 'image/webp' });
  } catch {
    return file;
  } finally {
    bitmap?.close?.();
  }
}

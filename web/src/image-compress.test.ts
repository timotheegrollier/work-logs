import { afterEach, describe, expect, test, vi } from 'vitest';
import { compressChatImage, fitImageSize, MAX_IMAGE_SIDE } from './image-compress';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('compression des images du chat', () => {
  test('garde le rapport et borne le côté le plus long', () => {
    expect(fitImageSize(2000, 1000)).toEqual({ width: MAX_IMAGE_SIDE, height: 512 });
    expect(fitImageSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitImageSize(0, 0)).toEqual({ width: 0, height: 0 });
  });

  test('réencode une grande image en WebP plus léger, sans renommer la pièce', async () => {
    const drawImage = vi.fn();
    const convertToBlob = vi.fn(async () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }));
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 2000, height: 1000, close: vi.fn() })));
    vi.stubGlobal('OffscreenCanvas', class {
      getContext() { return { drawImage }; }
      convertToBlob = convertToBlob;
    });
    const original = new File([new Uint8Array(500 * 1024)], 'atelier.png', { type: 'image/png' });
    const result = await compressChatImage(original, { width: 2000, height: 1000 });
    expect(result.name).toBe('atelier.png');
    expect(result.type).toBe('image/webp');
    expect(result.size).toBe(3);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, MAX_IMAGE_SIDE, 512);
    expect(convertToBlob).toHaveBeenCalledWith({ type: 'image/webp', quality: 0.8 });
  });

  test('n’agrandit pas une image déjà petite et légère', async () => {
    const decode = vi.fn();
    vi.stubGlobal('createImageBitmap', decode);
    const file = new File(['petit'], 'note.png', { type: 'image/png' });
    expect(await compressChatImage(file, { width: 320, height: 200 })).toBe(file);
    expect(decode).not.toHaveBeenCalled();
  });

  test('sans décodeur ou si le WebP est plus lourd, la pièce d’origine reste utilisable', async () => {
    const file = new File([new Uint8Array(500 * 1024)], 'photo.png', { type: 'image/png' });
    vi.stubGlobal('createImageBitmap', undefined);
    expect(await compressChatImage(file, { width: 2000, height: 1000 })).toBe(file);

    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 2000, height: 1000, close: vi.fn() })));
    vi.stubGlobal('OffscreenCanvas', class {
      getContext() { return { drawImage: vi.fn() }; }
      async convertToBlob() { return new Blob([new Uint8Array(600 * 1024)], { type: 'image/webp' }); }
    });
    expect(await compressChatImage(file, { width: 2000, height: 1000 })).toBe(file);
  });
});

import { fitWithin } from '../repairs/helpers';

export const PRODUCT_PHOTO_MAX = 600;
export const PRODUCT_PHOTO_LIMIT = 4;
const MAX_BYTES = 120 * 1024;

/** Approximate decoded size of a base64 data URL. */
export function dataUrlBytes(url: string): number {
  const i = url.indexOf(',');
  return Math.floor(((url.length - i - 1) * 3) / 4);
}

/** Read an image file, shrink it to at most 600px on the long side and return a JPEG data URL under about 120KB. */
export async function productPhotoFromFile(file: File, max = PRODUCT_PHOTO_MAX): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not a picture');
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error('Could not read that picture');
  }
  const { w, h } = fitWithin(bmp.width, bmp.height, max);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process the photo');
  // White behind transparent PNGs so they do not turn black as JPEG.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  let q = 0.72;
  let url = canvas.toDataURL('image/jpeg', q);
  while (dataUrlBytes(url) > MAX_BYTES && q > 0.3) {
    q -= 0.1;
    url = canvas.toDataURL('image/jpeg', q);
  }
  return url;
}

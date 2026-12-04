import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const MAX_PHOTO_SIDE = 1024;
export const JPEG_QUALITY = 0.8;

export function toFileUri(path: string): string {
  return path.startsWith('file://') || path.startsWith('content://') ? path : `file://${path}`;
}

/** Redimensiona (lado mayor 1024 px) y recomprime a JPEG 0.8. Devuelve la URI del archivo nuevo. */
export async function preparePhoto(uri: string): Promise<string> {
  const loadCtx = ImageManipulator.manipulate(toFileUri(uri));
  const original = await loadCtx.renderAsync();
  let output = original;
  const longest = Math.max(original.width, original.height);
  if (longest > MAX_PHOTO_SIDE) {
    const resizeCtx = ImageManipulator.manipulate(original);
    output = await (original.width >= original.height
      ? resizeCtx.resize({ width: MAX_PHOTO_SIDE })
      : resizeCtx.resize({ height: MAX_PHOTO_SIDE })
    ).renderAsync();
    resizeCtx.release();
  }
  const saved = await output.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
  loadCtx.release();
  if (output !== original) output.release();
  original.release();
  return saved.uri;
}

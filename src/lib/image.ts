const HEIF_EXTENSIONS = new Set(['heic', 'heif', 'heics', 'heifs']);
const HEIF_MIME_TYPES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
]);
const TIFF_EXTENSIONS = new Set(['tif', 'tiff']);

export async function decodeImageFile(file: File): Promise<Blob> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const mimeType = file.type.toLowerCase();

  if (TIFF_EXTENSIONS.has(extension) || mimeType === 'image/tiff') {
    try {
      const UTIF = await import('utif');
      const data = await file.arrayBuffer();
      const [ifd] = UTIF.decode(data);
      if (!ifd) throw new Error('The TIFF file contains no image pages.');
      UTIF.decodeImage(data, ifd);
      const canvas = document.createElement('canvas');
      canvas.width = ifd.width;
      canvas.height = ifd.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Unable to create an image conversion canvas.');
      const rgba = UTIF.toRGBA8(ifd);
      context.putImageData(
        new ImageData(new Uint8ClampedArray(rgba), ifd.width, ifd.height),
        0,
        0,
      );
      const png = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png'),
      );
      if (!png) throw new Error('The TIFF conversion did not produce image data.');
      return png;
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown decoder error.';
      throw new Error(`Unable to decode "${file.name}" as TIFF: ${reason}`);
    }
  }

  if (!HEIF_EXTENSIONS.has(extension) && !HEIF_MIME_TYPES.has(mimeType)) {
    return file;
  }

  try {
    const { default: convertHeif } = await import('heic2any');
    const converted = await convertHeif({ blob: file, toType: 'image/png' });
    const image = Array.isArray(converted) ? converted[0] : converted;
    if (!(image instanceof Blob) || image.size === 0) {
      throw new Error('The HEIF decoder returned no image data.');
    }
    return image;
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Unknown decoder error.';
    throw new Error(`Unable to decode "${file.name}" as HEIC/HEIF: ${reason}`);
  }
}

export function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The selected file is not a supported image.'));
    img.src = url;
  });
}

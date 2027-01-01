import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { createId } from './id';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const separator = dataUrl.indexOf(',');
      if (separator < 0) {
        reject(new Error('Unable to encode the export for Android.'));
        return;
      }
      resolve(dataUrl.slice(separator + 1));
    };
    reader.onerror = () => reject(new Error('Unable to read the export for Android.'));
    reader.readAsDataURL(blob);
  });
}

export async function shareFileFromAndroid(blob: Blob, filename: string): Promise<void> {
  const safeFilename = filename.replace(/[\\/]/g, '_').trim();
  if (!safeFilename) {
    throw new Error('Export filename is empty.');
  }

  const data = await blobToBase64(blob);
  const file = await Filesystem.writeFile({
    path: `exports/${createId()}-${safeFilename}`,
    data,
    directory: Directory.Cache,
    recursive: true,
  });

  await Share.share({
    title: safeFilename,
    files: [file.uri],
    dialogTitle: `Export ${safeFilename}`,
  });
}

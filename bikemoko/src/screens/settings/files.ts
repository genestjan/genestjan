import { Capacitor } from '@capacitor/core';

/**
 * Save text as a file. Web and Windows app: a normal download. Android app: write the file and open the share sheet
 * (a WebView ignores `<a download>`). Resolves only after the file was really saved or handed over, and rejects with a
 * readable error otherwise, so callers can show their success message after `await`.
 */
export async function downloadText(filename: string, text: string, mime = 'text/plain'): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const safe = filename.replace(/[^\w.-]+/g, '_');
    const { uri } = await Filesystem.writeFile({ path: safe, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try {
      await Share.share({ title: safe, files: [uri], dialogTitle: 'Save or send this file' });
    } catch (e) {
      if (/cancel/i.test(e instanceof Error ? e.message : String(e))) throw new Error('Not saved: you closed the share screen.');
      throw new Error('Could not save the file. Try again.');
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

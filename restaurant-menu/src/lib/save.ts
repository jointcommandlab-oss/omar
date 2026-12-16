import { errCode, inClaude, use, type Downloads } from './claude';

export type SaveResult = 'saved' | 'declined' | 'unavailable';

/**
 * Hand a file the page made to the person. Inside Claude a page may not download by itself:
 * the platform shows its own save prompt, which the person may decline. Anywhere else it is
 * a normal browser download.
 */
export async function saveFile(filename: string, data: Blob | string): Promise<SaveResult> {
  if (inClaude()) {
    const dl = await use<Downloads>('downloads');
    if (!dl) return 'unavailable';
    try {
      await dl.save({ filename, data });
      return 'saved';
    } catch (e) {
      return errCode(e) === 'declined' ? 'declined' : 'unavailable';
    }
  }
  try {
    const blob = typeof data === 'string' ? new Blob([data]) : data;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return 'saved';
  } catch {
    return 'unavailable';
  }
}

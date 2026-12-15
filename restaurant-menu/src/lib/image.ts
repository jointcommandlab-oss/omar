// Photos are shrunk on the device before they are stored, so a 12 MP iPad
// photo becomes ~100 KB and the whole menu stays fast.
async function load(file: Blob): Promise<{ img: CanvasImageSource; w: number; h: number; done: () => void }> {
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file);
      return { img: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close() };
    } catch {
      /* fall back to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('image'));
    img.src = url;
  });
  return { img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

async function draw(file: Blob, maxSide: number, type: 'image/jpeg' | 'image/png'): Promise<HTMLCanvasElement> {
  const { img, w, h, done } = await load(file);
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d')!;
  if (type === 'image/jpeg') {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, cw, ch);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, cw, ch);
  done();
  return canvas;
}

export async function resizeImage(file: Blob, maxSide: number, type: 'image/jpeg' | 'image/png' = 'image/jpeg', quality = 0.82): Promise<string> {
  return (await draw(file, maxSide, type)).toDataURL(type, quality);
}

/** Same, as a Blob (for sending to Claude). */
export async function resizeToBlob(file: Blob, maxSide: number, quality = 0.85): Promise<Blob> {
  const canvas = await draw(file, maxSide, 'image/jpeg');
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('image'))), 'image/jpeg', quality));
}

/** A data: URL back into a Blob, without fetch (blocked in sandboxed pages). */
export function dataUrlToBlob(url: string): Blob {
  const [head, body = ''] = url.split(',', 2);
  const type = /data:([^;,]+)/.exec(head)?.[1] ?? 'application/octet-stream';
  const b64 = /;base64/.test(head);
  const bin = b64 ? atob(body) : decodeURIComponent(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** Full photo for the dish page and a smaller one for the cards (sharp on an iPad at card size). */
export async function dishPhoto(file: Blob) {
  const [image, thumb] = await Promise.all([resizeImage(file, 1350, 'image/jpeg', 0.82), resizeImage(file, 800, 'image/jpeg', 0.8)]);
  return { image, thumb };
}

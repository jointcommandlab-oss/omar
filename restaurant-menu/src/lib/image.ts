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

export async function resizeImage(file: Blob, maxSide: number, type: 'image/jpeg' | 'image/png' = 'image/jpeg', quality = 0.82): Promise<string> {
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
  return canvas.toDataURL(type, quality);
}

/** Full photo for the dish page and a small one for the cards. */
export async function dishPhoto(file: Blob) {
  const [image, thumb] = await Promise.all([resizeImage(file, 1280, 'image/jpeg', 0.8), resizeImage(file, 480, 'image/jpeg', 0.78)]);
  return { image, thumb };
}

// QR codes for the tables, drawn in the page itself: nothing is sent to an outside service.
// The same code makes the small previews (SVG path), a print-ready card (PNG) and a sheet of
// cards to print and cut (PDF, four A6 cards to an A4 page).
import qrcode from 'qrcode-generator';

/** The modules of a QR code. Level Q: a printed code still scans when a quarter of it is scratched or stained. */
export function qrModules(text: string) {
  const q = qrcode(0, 'Q');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  return { n, dark: (r: number, c: number) => q.isDark(r, c) };
}

/** The dark modules as one SVG path, a unit square each. */
export function qrPath(text: string) {
  const { n, dark } = qrModules(text);
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return { d, n };
}

export interface QrCard {
  /** What the code opens. */
  url: string;
  /** The place's name, in Arabic and in English. */
  nameAr: string;
  nameEn: string;
  /** The table, or undefined for the code that opens the menu without one. */
  table?: number;
}
export interface QrTheme {
  brand: string;
  page: string;
}

// A6 at 300 dpi; an A4 page holds four.
const CW = 1240;
const CH = 1748;
const PW = 2480;
const PH = 3508;
const INK = '#221518';
const MUTED = '#6f5f5c';

const AR = '"El Messiri", "IBM Plex Sans Arabic", "Noto Naskh Arabic", "Geeza Pro", Tahoma, sans-serif';
const EN = '"Playfair Display", Georgia, "Times New Roman", serif';
const TEXT = '"IBM Plex Sans Arabic", "Noto Sans Arabic", "Geeza Pro", Tahoma, Arial, sans-serif';

/** Canvas text uses a web font only once it has loaded; wait for the ones the card needs, but never for long. */
async function fontsReady() {
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (!fonts?.load) return;
  const wanted = [fonts.load(`700 100px ${AR}`, 'أوف كافيه طاولة'), fonts.load(`600 60px ${EN}`, 'OFF CAFE Table'), fonts.load(`500 44px ${TEXT}`, 'امسح الرمز Scan')];
  await Promise.race([Promise.all(wanted).catch(() => undefined), new Promise((r) => setTimeout(r, 2500))]);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Text centred on x, shrunk until it fits maxW. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, weight: number, size: number, family: string, rtl: boolean) {
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  let px = size;
  do {
    ctx.font = `${weight} ${px}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
    px -= 4;
  } while (px > 24);
  ctx.fillText(text, x, y);
}

/** One card, its top-left corner at (ox, oy): name, code, table, and how to use it in both languages. */
function drawCard(ctx: CanvasRenderingContext2D, card: QrCard, theme: QrTheme, ox: number, oy: number) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.fillStyle = theme.page;
  ctx.fillRect(0, 0, CW, CH);

  // Frame: a fine double line in the brand colour.
  ctx.strokeStyle = theme.brand;
  ctx.lineWidth = 7;
  roundRect(ctx, 64, 64, CW - 128, CH - 128, 72);
  ctx.stroke();
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2.5;
  roundRect(ctx, 86, 86, CW - 172, CH - 172, 54);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const cx = CW / 2;
  const maxW = CW - 300;
  ctx.fillStyle = theme.brand;
  fitText(ctx, card.nameAr, cx, 292, maxW, 700, 132, AR, true);
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '10px';
  } catch {
    /* older browsers: no letter spacing */
  }
  fitText(ctx, card.nameEn.toUpperCase(), cx, 378, maxW, 600, 50, EN, false);
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px';
  } catch {
    /* as above */
  }

  // A small flourish under the name.
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 150, 432);
  ctx.lineTo(cx - 26, 432);
  ctx.moveTo(cx + 26, 432);
  ctx.lineTo(cx + 150, 432);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, 432, 9, 0, Math.PI * 2);
  ctx.fill();

  // The code on a white tile, with the quiet zone a scanner needs around it.
  const tile = 760;
  const tx = cx - tile / 2;
  const ty = 500;
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, tx, ty, tile, tile, 56);
  ctx.fill();
  ctx.strokeStyle = theme.brand;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.globalAlpha = 1;
  const { n, dark } = qrModules(card.url);
  const m = Math.floor(tile / (n + 8));
  const q0x = Math.round(cx - (n * m) / 2);
  const q0y = Math.round(ty + tile / 2 - (n * m) / 2);
  ctx.fillStyle = '#111111';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dark(r, c)) ctx.fillRect(q0x + c * m, q0y + r * m, m, m);

  // What the code is for.
  ctx.fillStyle = INK;
  if (card.table) {
    fitText(ctx, `طاولة ${card.table}`, cx, 1418, maxW, 700, 116, AR, true);
    ctx.fillStyle = theme.brand;
    fitText(ctx, `Table ${card.table}`, cx, 1492, maxW, 600, 52, EN, false);
  } else {
    fitText(ctx, 'المنيو', cx, 1418, maxW, 700, 116, AR, true);
    ctx.fillStyle = theme.brand;
    fitText(ctx, 'Menu', cx, 1492, maxW, 600, 52, EN, false);
  }
  ctx.fillStyle = MUTED;
  fitText(ctx, 'وجّه كاميرا الجوال إلى الرمز لفتح المنيو', cx, 1580, maxW, 500, 42, TEXT, true);
  fitText(ctx, 'Point your phone camera at the code to open the menu', cx, 1636, maxW, 400, 34, TEXT, false);
  ctx.restore();
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), type, quality));
}

/** One card as a print-ready picture (A6 at 300 dpi). */
export async function cardPng(card: QrCard, theme: QrTheme): Promise<Blob> {
  await fontsReady();
  const canvas = document.createElement('canvas');
  canvas.width = CW;
  canvas.height = CH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  drawCard(ctx, card, theme, 0, 0);
  return toBlob(canvas, 'image/png');
}

/** Every card on A4 pages, four to a page with cut marks, as one PDF. Each page is a picture, so the fonts travel with it. */
export async function sheetPdf(cards: QrCard[], theme: QrTheme): Promise<Blob> {
  await fontsReady();
  const canvas = document.createElement('canvas');
  canvas.width = PW;
  canvas.height = PH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  const pages: Uint8Array[] = [];
  for (let i = 0; i < cards.length; i += 4) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PW, PH);
    cards.slice(i, i + 4).forEach((card, k) => drawCard(ctx, card, theme, (k % 2) * CW, Math.floor(k / 2) * (PH / 2)));
    // Where to cut.
    ctx.save();
    ctx.strokeStyle = '#b9b0aa';
    ctx.lineWidth = 2;
    ctx.setLineDash([18, 14]);
    ctx.beginPath();
    ctx.moveTo(PW / 2, 0);
    ctx.lineTo(PW / 2, PH);
    ctx.moveTo(0, PH / 2);
    ctx.lineTo(PW, PH / 2);
    ctx.stroke();
    ctx.restore();
    pages.push(new Uint8Array(await (await toBlob(canvas, 'image/jpeg', 0.92)).arrayBuffer()));
  }
  return pdfOfJpegs(pages, PW, PH);
}

/** A PDF whose pages are JPEG pictures filling an A4 sheet. */
export function pdfOfJpegs(pages: Uint8Array[], w: number, h: number): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let at = 0;
  const put = (chunk: string | Uint8Array) => {
    const bytes = typeof chunk === 'string' ? enc.encode(chunk) : chunk;
    parts.push(bytes);
    at += bytes.length;
  };
  const obj = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = at;
    put(`${id} 0 obj\n${body}\n`);
    if (stream) {
      put('stream\n');
      put(stream);
      put('\nendstream\n');
    }
    put('endobj\n');
  };
  // Objects: 1 catalog, 2 page list, then page, picture and drawing for each page.
  const A4W = 595.28;
  const A4H = 841.89;
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  put('%PDF-1.4\n%âãÏÓ\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  pages.forEach((jpeg, i) => {
    const page = 3 + i * 3;
    const draw = enc.encode(`q ${A4W} 0 0 ${A4H} 0 0 cm /Im0 Do Q`);
    obj(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4W} ${A4H}] /Resources << /XObject << /Im0 ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`);
    obj(page + 1, `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
    obj(page + 2, `<< /Length ${draw.length} >>`, draw);
  });
  const count = 3 + pages.length * 3;
  const xref = at;
  let table = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let id = 1; id < count; id++) table += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  put(table);
  put(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}

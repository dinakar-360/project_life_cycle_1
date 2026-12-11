// Makes the monthly client report as PDF (A4 portrait) and PPT (16:9), in the client's colours
// (approved Phase 6 design). Pure functions: data in, file bytes out.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import PDFDocument from 'pdfkit';
import PptxGenJS from 'pptxgenjs';

export interface RenderItem {
  title: string; type: string; deliveredLabel: string; note: string;
  /** JPEG preview, or null. */
  image: Buffer | null;
  isVideo: boolean;
  /** Where the original lives on the NAS (shown for videos too big to embed). */
  nasName: string;
  /** The video itself, when small enough to embed in the PPT. */
  video?: { data: Buffer; mime: string };
}
export interface RenderInput {
  client: { name: string; primary: string | null; secondary: string | null; logo: Buffer | null };
  author: { name: string; title: string };
  monthLabel: string;
  summary: string;
  items: RenderItem[];
}

const GOLD = ['#d9b45a', '#f6e2a4'];
const STUDIO = '360 BC The Brand Club';

/** Client colours (or 360 BC gold) plus a deep "ink" made from the main colour. */
function palette(c: RenderInput['client']) {
  const b1 = c.primary ?? GOLD[0];
  const b2 = c.secondary ?? (c.primary ? mix(c.primary, '#ffffff', 0.45) : GOLD[1]);
  return { b1, b2, ink: mix(b1, '#0b0b10', 0.82), soft: mix(b1, '#ffffff', 0.91) };
}
function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
/** The standard PDF fonts only know Latin text; anything else becomes "?" rather than breaking the file. */
const latin = (s: string) => s.replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff‘’“”–—…•€]/g, '?');
/** With Noto Sans Tamil (assets/fonts): English and Tamil print; other scripts still become "?". */
const latinTamil = (s: string) => s.replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff‘’“”–—…•€₹\u0b80-\u0bff\u200c\u200d]/g, '?');
const FONT_DIR = resolve('assets/fonts'); // the server's working folder (apps/server, or /app/apps/server in Docker)
const NOTO = { R: join(FONT_DIR, 'NotoSansTamil_400Regular.ttf'), B: join(FONT_DIR, 'NotoSansTamil_700Bold.ttf') };
const HAS_NOTO = existsSync(NOTO.R) && existsSync(NOTO.B);
const mark = (name: string) => name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || '•';
function countsByType(items: RenderItem[]) {
  const m = new Map<string, number>();
  for (const i of items) m.set(i.type, (m.get(i.type) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

// ───────────────────────── PDF ─────────────────────────

export function renderPdf(d: RenderInput): Promise<Buffer> {
  const { b1, b2, ink, soft } = palette(d.client);
  const txt = HAS_NOTO ? latinTamil : latin;
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: txt(`${d.client.name} · ${d.monthLabel}`), Author: STUDIO } });
  if (HAS_NOTO) { doc.registerFont('Body', NOTO.R); doc.registerFont('Body-Bold', NOTO.B); }
  const F = HAS_NOTO ? { R: 'Body', B: 'Body-Bold', I: 'Body' } : { R: 'Helvetica', B: 'Helvetica-Bold', I: 'Helvetica-Oblique' };
  const W = doc.page.width, H = doc.page.height, M = 46;
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on('end', () => res(Buffer.concat(chunks))));
  let page = 1;

  const logoBox = (x: number, y: number, size: number, onDark: boolean) => {
    // A real logo always sits on white (it may share the brand colour); initials sit on the brand colour.
    const white = onDark || !!d.client.logo;
    doc.roundedRect(x, y, size, size, size * 0.22).fill(white ? '#ffffff' : b1);
    if (white && !onDark) doc.roundedRect(x, y, size, size, size * 0.22).lineWidth(0.8).strokeColor('#dcdce2').stroke();
    if (d.client.logo) doc.image(d.client.logo, x + size * 0.12, y + size * 0.12, { fit: [size * 0.76, size * 0.76], align: 'center', valign: 'center' });
    else doc.fillColor(onDark ? b1 : '#ffffff').font(F.B).fontSize(size * 0.32).text(mark(d.client.name), x, y + size * 0.33, { width: size, align: 'center' });
  };
  const footer = (dark = false) => {
    doc.font(F.R).fontSize(8).fillColor(dark ? '#9a9aa6' : '#8a8a94');
    doc.text(txt(page === 1 ? STUDIO : `${d.client.name} · ${d.monthLabel}`), M, H - 30, { width: W / 2, lineBreak: false });
    doc.text(String(page), W - M - 40, H - 30, { width: 40, align: 'right', lineBreak: false });
  };
  const header = (label: string) => {
    logoBox(M, M - 6, 26, false);
    doc.font(F.B).fontSize(10).fillColor('#4b4b55').text(txt(`${d.monthLabel} · ${label}`), M + 36, M + 2, { width: W - 2 * M - 36, align: 'right' });
    doc.moveTo(M, M + 30).lineTo(W - M, M + 30).lineWidth(2).strokeColor(b1).stroke();
  };
  const image = (img: Buffer | null, x: number, y: number, w: number, h: number, isVideo: boolean) => {
    doc.save().roundedRect(x, y, w, h, 6).clip();
    doc.rect(x, y, w, h).fill(soft);
    if (img) doc.image(img, x, y, { fit: [w, h], align: 'center', valign: 'center' });
    else doc.font(F.R).fontSize(9).fillColor('#9a9aa6').text('No preview', x, y + h / 2 - 5, { width: w, align: 'center' });
    doc.restore();
    if (isVideo) {
      const r = Math.min(w, h) * 0.12, cx = x + w / 2, cy = y + h / 2;
      doc.circle(cx, cy, r).fillOpacity(0.55).fill('#000000').fillOpacity(1);
      doc.polygon([cx - r * 0.35, cy - r * 0.5], [cx - r * 0.35, cy + r * 0.5], [cx + r * 0.55, cy]).fill('#ffffff');
    }
  };

  // Cover
  doc.rect(0, 0, W, H).fill(ink);
  const grad = doc.linearGradient(0, 0, W, H * 0.46).stop(0, b1).stop(1, b2);
  doc.polygon([0, 0], [W, 0], [W, H * 0.36], [0, H * 0.46]).fill(grad);
  logoBox(M, M, 64, true);
  let y = H * 0.55;
  doc.font(F.B).fontSize(9).fillColor(b2).text('MONTHLY CREATIVE REPORT', M, y, { characterSpacing: 2 });
  doc.font(F.B).fontSize(40).fillColor('#ffffff').text(txt(d.client.name), M, y + 22, { width: W - 2 * M });
  y = doc.y + 4;
  doc.font(F.B).fontSize(24).fillColor(b2).text(txt(d.monthLabel), M, y);
  y = doc.y + 26;
  doc.font(F.B).fontSize(12).fillColor('#ffffff').text(txt(d.author.name), M, y);
  doc.font(F.R).fontSize(10).fillColor('#c9c9d2').text(txt(`${d.author.title} · ${STUDIO}`), M, doc.y + 2);
  if (d.summary) doc.font(F.I).fontSize(11).fillColor('#e6e6ee').text(txt(d.summary), M, doc.y + 18, { width: W - 2 * M });
  footer(true);

  // Summary
  doc.addPage(); page++;
  header('Summary');
  y = M + 56;
  doc.font(F.B).fontSize(56).fillColor(b1).text(String(d.items.length), M, y, { continued: false });
  const numW = doc.font(F.B).fontSize(56).widthOfString(String(d.items.length)) + 18;
  doc.font(F.R).fontSize(13).fillColor('#4b4b55').text(txt(`creative${d.items.length === 1 ? '' : 's'} delivered for ${d.client.name} in ${d.monthLabel}`), M + numW, y + 22, { width: W - 2 * M - numW });
  y += 86;
  const counts = countsByType(d.items).slice(0, 6);
  const cw = (W - 2 * M - (counts.length - 1) * 8) / Math.max(1, counts.length);
  counts.forEach(([t, n], i) => {
    const x = M + i * (cw + 8);
    doc.roundedRect(x, y, cw, 54, 8).fill(soft);
    doc.font(F.B).fontSize(20).fillColor(ink).text(String(n), x, y + 9, { width: cw, align: 'center' });
    doc.font(F.R).fontSize(8.5).fillColor('#5c5c66').text(txt(t), x + 4, y + 34, { width: cw - 8, align: 'center', lineBreak: false, ellipsis: true });
  });
  y += 74;
  const tw = (W - 2 * M - 2 * 10) / 3, th = tw * 1.2;
  d.items.slice(0, 9).forEach((it, i) => {
    const x = M + (i % 3) * (tw + 10), yy = y + Math.floor(i / 3) * (th + 10);
    if (yy + th < H - 50) image(it.image, x, yy, tw, th, it.isVideo);
  });
  footer();

  // Creatives, two per page
  for (let i = 0; i < d.items.length; i += 2) {
    doc.addPage(); page++;
    header('Creatives');
    d.items.slice(i, i + 2).forEach((it, k) => {
      const top = M + 50 + k * ((H - M - 50 - 50) / 2), boxH = (H - M - 50 - 50) / 2 - 24;
      const iw = (W - 2 * M) * 0.44;
      image(it.image, M, top, iw, boxH, it.isVideo);
      const tx = M + iw + 22, tw2 = W - M - tx;
      doc.font(F.B).fontSize(8.5).fillColor(b1).text(txt(`${it.type} · delivered ${it.deliveredLabel}`.toUpperCase()), tx, top + boxH / 2 - 40, { width: tw2, characterSpacing: 1 });
      doc.font(F.B).fontSize(17).fillColor(ink).text(txt(it.title), tx, doc.y + 6, { width: tw2 });
      if (it.note) doc.font(F.R).fontSize(10.5).fillColor('#4b4b55').text(txt(it.note), tx, doc.y + 6, { width: tw2, lineGap: 2 });
      if (it.isVideo) doc.font(F.R).fontSize(8.5).fillColor('#8a8a94').text(txt(`Video file: ${it.nasName}`), tx, doc.y + 8, { width: tw2 });
    });
    footer();
  }
  doc.end();
  return done;
}

// ───────────────────────── PPT ─────────────────────────

const hex = (c: string) => c.replace('#', '').toUpperCase();
const b64 = (mime: string, data: Buffer) => `${mime};base64,${data.toString('base64')}`;

export async function renderPptx(d: RenderInput): Promise<Buffer> {
  const { b1, b2, ink, soft } = palette(d.client);
  const p = new PptxGenJS();
  p.layout = 'LAYOUT_16x9'; // 10 × 5.625 in
  p.title = `${d.client.name} · ${d.monthLabel}`;
  p.company = STUDIO;
  const H = 5.625;
  const total = d.items.length + 2;

  const logo = (s: PptxGenJS.Slide, x: number, y: number, size: number, onDark: boolean) => {
    const white = onDark || !!d.client.logo;
    s.addShape('roundRect', { x, y, w: size, h: size, rectRadius: 0.12, fill: { color: white ? 'FFFFFF' : hex(b1) }, line: white && !onDark ? { color: 'DCDCE2', width: 0.75 } : { type: 'none' } });
    if (d.client.logo) s.addImage({ data: b64('image/png', d.client.logo), x: x + size * 0.12, y: y + size * 0.12, w: size * 0.76, h: size * 0.76, sizing: { type: 'contain', w: size * 0.76, h: size * 0.76 } });
    else s.addText(mark(d.client.name), { x, y, w: size, h: size, align: 'center', valign: 'middle', bold: true, fontSize: size * 22, color: onDark ? hex(b1) : 'FFFFFF', fontFace: 'Arial' });
  };
  const head = (s: PptxGenJS.Slide, label: string) => {
    logo(s, 0.5, 0.35, 0.42, false);
    s.addText(`${d.monthLabel} · ${label}`, { x: 4, y: 0.35, w: 5.5, h: 0.42, align: 'right', valign: 'middle', fontSize: 12, bold: true, color: '4B4B55', fontFace: 'Arial' });
    s.addShape('line', { x: 0.5, y: 0.9, w: 9, h: 0, line: { color: hex(b1), width: 2 } });
  };
  const num = (s: PptxGenJS.Slide, n: number) => s.addText(`${n} / ${total}`, { x: 8.5, y: 5.15, w: 1, h: 0.3, align: 'right', fontSize: 9, color: '8A8A94', fontFace: 'Arial' });

  // Cover
  const c = p.addSlide();
  c.background = { color: hex(ink) };
  c.addShape('rtTriangle', { x: 5.2, y: 0, w: 4.8, h: H, flipH: true, fill: { color: hex(b1) }, line: { type: 'none' } });
  c.addShape('rtTriangle', { x: 7.4, y: 0, w: 2.6, h: H * 0.6, flipH: true, fill: { color: hex(b2) }, line: { type: 'none' } });
  logo(c, 0.6, 0.55, 0.8, true);
  c.addText(`MONTHLY CREATIVE REPORT · ${d.monthLabel.toUpperCase()}`, { x: 0.6, y: 2.45, w: 6, h: 0.3, fontSize: 11, bold: true, color: hex(b2), charSpacing: 2, fontFace: 'Arial' });
  c.addText(d.client.name, { x: 0.6, y: 2.75, w: 6, h: 0.9, fontSize: 48, bold: true, color: 'FFFFFF', fontFace: 'Arial' });
  c.addText(`${d.author.name} · ${d.author.title}, ${STUDIO}`, { x: 0.6, y: 3.7, w: 6, h: 0.35, fontSize: 14, color: 'D0D0D8', fontFace: 'Arial' });
  if (d.summary) c.addText(d.summary, { x: 0.6, y: 4.15, w: 5.2, h: 0.9, fontSize: 12, italic: true, color: 'E6E6EE', fontFace: 'Arial', valign: 'top' });

  // Summary
  const s = p.addSlide();
  head(s, 'Summary');
  s.addText(String(d.items.length), { x: 0.5, y: 1.4, w: 2.4, h: 1.4, fontSize: 96, bold: true, color: hex(b1), fontFace: 'Arial' });
  s.addText(`creative${d.items.length === 1 ? '' : 's'} delivered for ${d.client.name} in ${d.monthLabel}`, { x: 0.55, y: 2.8, w: 4, h: 0.8, fontSize: 18, color: '4B4B55', fontFace: 'Arial', valign: 'top' });
  countsByType(d.items).slice(0, 7).forEach(([t, n], i) => {
    const y = 1.25 + i * 0.55;
    s.addShape('roundRect', { x: 5.4, y, w: 4.1, h: 0.46, rectRadius: 0.08, fill: { color: hex(soft) }, line: { type: 'none' } });
    s.addText(t, { x: 5.6, y, w: 3, h: 0.46, valign: 'middle', fontSize: 14, color: '33333A', fontFace: 'Arial' });
    s.addText(String(n), { x: 8.6, y, w: 0.7, h: 0.46, valign: 'middle', align: 'right', fontSize: 18, bold: true, color: hex(ink), fontFace: 'Arial' });
  });
  num(s, 2);

  // One creative per slide
  d.items.forEach((it, i) => {
    const sl = p.addSlide();
    const box = { x: 0.5, y: 0.45, w: 4.6, h: 4.75 };
    sl.addShape('roundRect', { ...box, rectRadius: 0.1, fill: { color: hex(soft) }, line: { type: 'none' } });
    if (it.video) {
      sl.addMedia({ type: 'video', data: b64(it.video.mime, it.video.data), ...box, ...(it.image ? { cover: b64('image/jpeg', it.image) } : {}) });
    } else if (it.image) {
      sl.addImage({ data: b64('image/jpeg', it.image), ...box, sizing: { type: 'contain', w: box.w, h: box.h } });
    }
    const tx = 5.5, tw = 4;
    sl.addText(`${it.type} · delivered ${it.deliveredLabel}`.toUpperCase(), { x: tx, y: 1.5, w: tw, h: 0.3, fontSize: 11, bold: true, color: hex(b1), charSpacing: 1, fontFace: 'Arial' });
    sl.addText(it.title, { x: tx, y: 1.85, w: tw, h: 0.9, fontSize: 26, bold: true, color: hex(ink), fontFace: 'Arial', valign: 'top' });
    if (it.note) sl.addText(it.note, { x: tx, y: 2.8, w: tw, h: 1.5, fontSize: 14, color: '4B4B55', fontFace: 'Arial', valign: 'top' });
    if (it.isVideo && !it.video) sl.addText(`Video file on the NAS: ${it.nasName}`, { x: tx, y: 4.35, w: tw, h: 0.5, fontSize: 10, color: '8A8A94', fontFace: 'Arial', valign: 'top' });
    num(sl, i + 3);
  });

  return (await p.write({ outputType: 'nodebuffer' })) as Buffer;
}

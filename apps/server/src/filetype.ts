// Recognises allowed upload types from their first bytes, not from the file name (checklist 040).

export interface FileType { ext: string; mime: string; kind: 'image' | 'pdf' | 'psd' | 'ai' | 'video' }

const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

/** Needs at least the first 16 bytes. Returns null for anything not allowed. */
export function detectType(head: Uint8Array, name: string): FileType | null {
  const lower = name.toLowerCase();
  if (starts(head, [0xff, 0xd8, 0xff])) return { ext: 'jpg', mime: 'image/jpeg', kind: 'image' };
  if (starts(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ext: 'png', mime: 'image/png', kind: 'image' };
  if (starts(head, [0x49, 0x49, 0x2a, 0x00]) || starts(head, [0x4d, 0x4d, 0x00, 0x2a])) return { ext: 'tif', mime: 'image/tiff', kind: 'image' };
  if (ascii(head, 0, 4) === '8BPS') return { ext: 'psd', mime: 'image/vnd.adobe.photoshop', kind: 'psd' };
  if (ascii(head, 0, 5) === '%PDF-') {
    // Illustrator files are PDF inside; keep the .ai name when that's what was sent.
    return lower.endsWith('.ai') ? { ext: 'ai', mime: 'application/postscript', kind: 'ai' } : { ext: 'pdf', mime: 'application/pdf', kind: 'pdf' };
  }
  if (ascii(head, 0, 4) === '%!PS' && lower.endsWith('.ai')) return { ext: 'ai', mime: 'application/postscript', kind: 'ai' };
  const box = ascii(head, 4, 8);
  if (box === 'ftyp') {
    const brand = ascii(head, 8, 12);
    return brand.startsWith('qt') ? { ext: 'mov', mime: 'video/quicktime', kind: 'video' } : { ext: 'mp4', mime: 'video/mp4', kind: 'video' };
  }
  if (['moov', 'mdat', 'wide', 'free'].includes(box) && lower.endsWith('.mov')) return { ext: 'mov', mime: 'video/quicktime', kind: 'video' };
  return null;
}

export const ALLOWED_TEXT = 'PSD, AI, PDF, JPG, PNG, TIFF, MP4 or MOV';

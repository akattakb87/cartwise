// GTIN / UPC / EAN handling. Products are matched across retailers by barcode, stored as 14 digits.

export function gtinCheckDigitOk(d: string): boolean {
  let sum = 0;
  for (let i = 0; i < d.length - 1; i++) {
    const n = d.charCodeAt(d.length - 2 - i) - 48;
    sum += n * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10 === d.charCodeAt(d.length - 1) - 48;
}

/** Normalize a UPC-A (12), EAN-13, GTIN-8 or GTIN-14 to 14 digits. Returns null if invalid. */
export function normalizeGtin(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().replace(/[\s-]/g, '');
  if (!/^\d+$/.test(s)) return null;
  if (![8, 12, 13, 14].includes(s.length)) return null;
  if (!gtinCheckDigitOk(s)) return null;
  return s.padStart(14, '0');
}

/** 12-digit UPC when the GTIN is a UPC (eBay's gtin filter takes UPCs). */
export function toUpc12(gtin14: string): string | null {
  return gtin14.startsWith('00') ? gtin14.slice(2) : null;
}

export function checkDigit(data: string): string {
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += (data.charCodeAt(data.length - 1 - i) - 48) * (i % 2 === 0 ? 3 : 1);
  return String((10 - (sum % 10)) % 10);
}

/**
 * Kroger product IDs are 13 digits: the UPC without its check digit, zero-padded.
 * Candidate IDs for a GTIN, most likely first (the second covers IDs that keep the check digit).
 */
export function toKrogerIds(gtin14: string): string[] {
  return [gtin14.slice(0, 13), gtin14.slice(1)];
}

/** GTIN-14 for a Kroger product ID (adds the check digit); falls back to the ID itself if it already carries one. */
export function fromKrogerId(id: string): string | null {
  const s = String(id).replace(/\D/g, '');
  if (s.length !== 13) return normalizeGtin(s);
  return s + checkDigit(s);
}

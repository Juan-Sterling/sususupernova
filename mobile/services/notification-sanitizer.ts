const PAYMENT_PACKAGE_KEYWORDS = [
  'mybca',
  'com.bca',
  'gopay',
  'com.gojek',
  'ovo.id',
  'id.dana',
  'mandiri',
  'livin',
  'shopeepay',
  'com.shopee',
];

const TRANSACTION_KEYWORDS = [
  'qris',
  'pembayaran berhasil',
  'pembayaran sukses',
  'transaksi berhasil',
  'transfer',
  'transfer masuk',
  'dana diterima',
  'uang masuk',
  'top up berhasil',
  'cashback',
  'refund',
  'gaji',
  'bayar',
  'dibayar',
  'berhasil dikirim',
  'rp',
  'idr',
];

const BLOCKED_KEYWORDS = [
  'kode otp',
  'otp anda',
  'jangan berikan kode',
  'promo spesial',
  'diskon hingga',
  'cashback hingga',
  'verifikasi akun',
];

const BALANCE_REGEX =
  /\b(?:saldo\s*(?:akhir|anda|tersedia|rekening|saat\s*ini)?|sisa\s*saldo|available\s*balance|balance)\s*[:=-]?\s*(?:rp\.?|idr)?\s*[\d.,]+/gi;

const ACCOUNT_REGEX = /\b(?:\d[ -]?){9,15}\d\b/g;

export function isAllowedPaymentPackage(packageName: string): boolean {
  const pkg = packageName.trim().toLowerCase();
  return PAYMENT_PACKAGE_KEYWORDS.some((kw) => pkg.includes(kw));
}

export function sanitizeNotificationText(text: string): string {
  if (!text) return '';
  return text
    .replace(BALANCE_REGEX, '[SALDO_DISENSOR]')
    .replace(ACCOUNT_REGEX, '[REKENING_DISENSOR]')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function isTransactionKeywordMatch(title: string, text: string): boolean {
  const combined = `${title} ${text}`.toLowerCase();
  if (BLOCKED_KEYWORDS.some((kw) => combined.includes(kw))) {
    return false;
  }
  return TRANSACTION_KEYWORDS.some((kw) => combined.includes(kw));
}

export function extractQuickAmount(text: string): number | null {
  const match = /(?:rp\.?|idr)\s*([\d.]+)(?:,\d{1,2})?/i.exec(text);
  if (!match) return null;
  const digits = match[1].replace(/\./g, '');
  const value = Number(digits);
  return Number.isFinite(value) && value > 0 ? value : null;
}

const DEDUP_WINDOW_MS = 2 * 60 * 1000;

export class DuplicateNotificationTracker {
  private readonly seen = new Map<number, number>();

  isDuplicate(amount: number, timestampMs: number): boolean {
    for (const [key, ts] of this.seen.entries()) {
      if (timestampMs - ts >= DEDUP_WINDOW_MS) {
        this.seen.delete(key);
      }
    }

    const lastSeen = this.seen.get(amount);
    if (lastSeen !== undefined && Math.abs(timestampMs - lastSeen) < DEDUP_WINDOW_MS) {
      return true;
    }

    this.seen.set(amount, timestampMs);
    return false;
  }
}

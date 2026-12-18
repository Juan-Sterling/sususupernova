const BALANCE_PHRASE_REGEX =
  /\b(?:saldo\s*(?:akhir|anda|tersedia|rekening|saat\s*ini)?|sisa\s*saldo|available\s*balance|balance)\s*[:=-]?\s*(?:rp\.?|idr)?\s*[\d.,]+/gi;

// Matches 10-16 digit account/card numbers (contiguous or separated by single spaces/hyphens),
// avoiding short amounts or phone-like prefixes only when 10-16 digits long.
const ACCOUNT_NUMBER_REGEX = /\b(?:\d[ -]?){9,15}\d\b/g;

/**
 * Defense-in-depth sanitizer that strips account numbers (10-16 digits)
 * and remaining-balance disclosures before sending notification text to Gemini.
 */
export function sanitizeNotificationText(text: string): string {
  if (!text) return '';

  return text
    .replace(BALANCE_PHRASE_REGEX, '[SALDO_DISENSOR]')
    .replace(ACCOUNT_NUMBER_REGEX, '[REKENING_DISENSOR]')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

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
  'debit',
  'kredit',
  'gopay',
  'ovo',
  'dana',
  'shopeepay',
  'mybca',
  'bca',
  'mandiri',
  'livin',
];

const NON_TRANSACTION_KEYWORDS = [
  'kode otp',
  'otp Anda',
  'jangan berikan kode',
  'promo spesial',
  'diskon hingga',
  'cashback hingga',
  'verifikasi akun',
];

/**
 * Fast local/server pre-filter to ignore obvious OTP or promo notifications
 * before calling Gemini API.
 */
export function mightBeTransactionNotification(title: string, text: string): boolean {
  const combined = `${title} ${text}`.toLowerCase();

  for (const blocked of NON_TRANSACTION_KEYWORDS) {
    if (combined.includes(blocked)) {
      return false;
    }
  }

  return TRANSACTION_KEYWORDS.some((kw) => combined.includes(kw));
}

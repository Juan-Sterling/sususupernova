import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DuplicateNotificationTracker,
  extractQuickAmount,
  isAllowedPaymentPackage,
  isTransactionKeywordMatch,
  sanitizeNotificationText,
} from '../services/notification-sanitizer';

test('isAllowedPaymentPackage whitelists Indonesian bank and e-wallet apps', () => {
  assert.equal(isAllowedPaymentPackage('com.bca.mybca.omni.android'), true);
  assert.equal(isAllowedPaymentPackage('com.gojek.app'), true);
  assert.equal(isAllowedPaymentPackage('ovo.id'), true);
  assert.equal(isAllowedPaymentPackage('id.dana'), true);
  assert.equal(isAllowedPaymentPackage('com.bankmandiri.livin'), true);
  assert.equal(isAllowedPaymentPackage('com.shopee.id'), true);
  assert.equal(isAllowedPaymentPackage('com.whatsapp'), false);
});

test('sanitizeNotificationText redacts account numbers and balance while preserving Rupiah amount', () => {
  const raw =
    'Pembayaran QRIS berhasil ke Warteg Pesona Rp 18.000 rek 123456789012. Saldo akhir Rp 950.000';
  const clean = sanitizeNotificationText(raw);

  assert.equal(clean.includes('123456789012'), false);
  assert.equal(clean.includes('950.000'), false);
  assert.equal(clean.includes('Rp 18.000'), true);
  assert.equal(extractQuickAmount(clean), 18000);
});

test('isTransactionKeywordMatch rejects OTP/promo and allows payment notifications', () => {
  assert.equal(
    isTransactionKeywordMatch('myBCA', 'Kode OTP Anda 123456. Jangan berikan kode ke siapapun.'),
    false
  );
  assert.equal(
    isTransactionKeywordMatch('GoPay', 'Pembayaran QRIS Rp 25.000 ke Kopi Kenangan berhasil'),
    true
  );
});

test('DuplicateNotificationTracker blocks identical amount within 2 minutes', () => {
  const tracker = new DuplicateNotificationTracker();
  const t0 = 1_700_000_000_000;

  assert.equal(tracker.isDuplicate(25000, t0), false);
  assert.equal(tracker.isDuplicate(25000, t0 + 60_000), true);
  assert.equal(tracker.isDuplicate(30000, t0 + 60_000), false);
  assert.equal(tracker.isDuplicate(25000, t0 + 125_000), false);
});

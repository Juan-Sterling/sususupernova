import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DuplicateNotificationTracker,
  extractQuickAmount,
  isAllowedPaymentPackage,
  isTransactionKeywordMatch,
  sanitizeNotificationText,
} from '../services/notification-sanitizer';
import {
  buildFinancialReportData,
  generateFinancialReportHtml,
} from '../services/pdf-report-builder';
import { Transaction } from '../types/nova';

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

test('isTransactionKeywordMatch recognizes income notifications', () => {
  assert.equal(
    isTransactionKeywordMatch('myBCA', 'Transfer masuk Rp 250.000 berhasil diterima'),
    true
  );
  assert.equal(
    isTransactionKeywordMatch('GoPay', 'Dana diterima Rp 150.000 dari Freelance'),
    true
  );
});

test('buildFinancialReportData aggregates confirmed income, expense, net cashflow, and custom range', () => {
  const refDate = new Date('2026-12-18T12:00:00+07:00');
  const sample: Transaction[] = [
    {
      id: '1',
      amount: 4500000,
      type: 'income',
      category: 'Salary',
      payment_method: 'Transfer',
      description: 'Gaji Desember',
      status: 'confirmed',
      created_at: '2026-12-05T09:00:00+07:00',
    },
    {
      id: '2',
      amount: 25000,
      type: 'expense',
      category: 'Food & Drink',
      payment_method: 'QRIS',
      description: 'Kopi Kenangan',
      status: 'confirmed',
      created_at: '2026-12-18T09:30:00+07:00',
    },
    {
      id: '3',
      amount: 500000,
      type: 'income',
      category: 'Freelance',
      payment_method: 'Transfer',
      description: 'Transfer Masuk Freelance',
      status: 'pending',
      created_at: '2026-12-18T10:00:00+07:00',
    },
  ];

  const monthly = buildFinancialReportData(sample, 'monthly', { referenceDate: refDate });
  assert.equal(monthly.totalIncome, 4500000);
  assert.equal(monthly.totalExpense, 25000);
  assert.equal(monthly.netCashflow, 4475000);
  assert.equal(monthly.transactions.length, 2);

  const daily = buildFinancialReportData(sample, 'daily', { referenceDate: refDate });
  assert.equal(daily.totalIncome, 0);
  assert.equal(daily.totalExpense, 25000);
  assert.equal(daily.transactions.length, 1);

  const custom = buildFinancialReportData(sample, 'custom', {
    customStart: new Date('2026-12-01T00:00:00+07:00'),
    customEnd: new Date('2026-12-10T00:00:00+07:00'),
  });
  assert.equal(custom.totalIncome, 4500000);
  assert.equal(custom.totalExpense, 0);

  const html = generateFinancialReportHtml(monthly);
  assert.match(html, /NOVA • LAPORAN KEUANGAN/);
  assert.match(html, /Kopi Kenangan/);
  assert.doesNotMatch(html, /Transfer Masuk Freelance/);
});

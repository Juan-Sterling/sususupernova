import { Timestamp } from 'firebase-admin/firestore';

export function parseIsoToTimestamp(isoOrDate?: string): Timestamp {
  if (!isoOrDate) return Timestamp.now();
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) {
    return Timestamp.now();
  }
  return Timestamp.fromDate(parsed);
}

export function serializeTimestamp(value: unknown): string {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

export function getCurrentMonthStart(): Timestamp {
  const now = new Date();
  const jakartaDate = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }));
  const startOfMonthJakarta = new Date(
    Date.UTC(jakartaDate.getFullYear(), jakartaDate.getMonth(), 1, -7, 0, 0, 0)
  );
  return Timestamp.fromDate(startOfMonthJakarta);
}

export function advanceBillingDate(current: Date, cycle: 'monthly' | 'yearly'): Date {
  const next = new Date(current.getTime());
  if (cycle === 'yearly') {
    next.setFullYear(next.getFullYear() + 1);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next;
}

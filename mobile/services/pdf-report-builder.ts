import { ReportPeriod, Transaction } from '@/types/nova';

export interface CategoryBreakdownItem {
  category: string;
  type: 'expense' | 'income';
  total: number;
  count: number;
}

export interface FinancialReportData {
  period: ReportPeriod;
  periodLabel: string;
  startDate: Date;
  endDate: Date;
  totalIncome: number;
  totalExpense: number;
  netCashflow: number;
  categoryBreakdown: CategoryBreakdownItem[];
  transactions: Transaction[];
  generatedAt: Date;
}

function formatRupiahLocal(amount: number): string {
  const abs = Math.round(Math.abs(amount));
  return `Rp ${abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function resolveReportRange(
  period: ReportPeriod,
  customStart?: Date,
  customEnd?: Date,
  referenceDate = new Date()
): { startDate: Date; endDate: Date; periodLabel: string } {
  const ref = new Date(referenceDate);

  if (period === 'daily') {
    const startDate = startOfDay(ref);
    const endDate = endOfDay(ref);
    return {
      startDate,
      endDate,
      periodLabel: `Periode Harian: ${formatShortDate(startDate)}`,
    };
  }

  if (period === 'weekly') {
    const endDate = endOfDay(ref);
    const startDate = startOfDay(new Date(ref.getTime() - 6 * 24 * 60 * 60 * 1000));
    return {
      startDate,
      endDate,
      periodLabel: `Periode Mingguan: ${formatShortDate(startDate)} - ${formatShortDate(endDate)}`,
    };
  }

  if (period === 'custom' && customStart && customEnd) {
    const orderedStart = customStart <= customEnd ? customStart : customEnd;
    const orderedEnd = customStart <= customEnd ? customEnd : customStart;
    const startDate = startOfDay(orderedStart);
    const endDate = endOfDay(orderedEnd);
    return {
      startDate,
      endDate,
      periodLabel: `Periode Custom: ${formatShortDate(startDate)} - ${formatShortDate(endDate)}`,
    };
  }

  const startDate = startOfDay(new Date(ref.getFullYear(), ref.getMonth(), 1));
  const endDate = endOfDay(new Date(ref.getFullYear(), ref.getMonth() + 1, 0));
  return {
    startDate,
    endDate,
    periodLabel: `Periode Bulanan: ${ref.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}`,
  };
}

export function buildFinancialReportData(
  allTransactions: Transaction[],
  period: ReportPeriod,
  options?: { customStart?: Date; customEnd?: Date; referenceDate?: Date }
): FinancialReportData {
  const { startDate, endDate, periodLabel } = resolveReportRange(
    period,
    options?.customStart,
    options?.customEnd,
    options?.referenceDate
  );

  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  const confirmedInRange = allTransactions
    .filter((tx) => {
      if (tx.status !== 'confirmed') return false;
      const ms = new Date(tx.created_at).getTime();
      return !Number.isNaN(ms) && ms >= startMs && ms <= endMs;
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  let totalIncome = 0;
  let totalExpense = 0;
  const catMap = new Map<string, CategoryBreakdownItem>();

  for (const tx of confirmedInRange) {
    if (tx.type === 'income') {
      totalIncome += tx.amount;
    } else {
      totalExpense += tx.amount;
    }

    const key = `${tx.type}::${tx.category}`;
    const prev = catMap.get(key);
    if (prev) {
      prev.total += tx.amount;
      prev.count += 1;
    } else {
      catMap.set(key, {
        category: tx.category,
        type: tx.type,
        total: tx.amount,
        count: 1,
      });
    }
  }

  const categoryBreakdown = Array.from(catMap.values()).sort((a, b) => b.total - a.total);

  return {
    period,
    periodLabel,
    startDate,
    endDate,
    totalIncome,
    totalExpense,
    netCashflow: totalIncome - totalExpense,
    categoryBreakdown,
    transactions: confirmedInRange,
    generatedAt: new Date(),
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateFinancialReportHtml(report: FinancialReportData): string {
  const netSign = report.netCashflow >= 0 ? '+' : '-';
  const netDisplay = `${netSign}${formatRupiahLocal(Math.abs(report.netCashflow))}`;

  const categoryRows =
    report.categoryBreakdown.length === 0
      ? '<tr><td colspan="3" class="muted">Belum ada transaksi terkonfirmasi pada periode ini.</td></tr>'
      : report.categoryBreakdown
          .map(
            (item) => `
        <tr>
          <td>${escapeHtml(item.category)} (${item.type === 'income' ? 'Pemasukan' : 'Pengeluaran'})</td>
          <td class="num">${item.count}x</td>
          <td class="num ${item.type === 'income' ? 'income' : 'expense'}">
            ${item.type === 'income' ? '+' : '-'}${formatRupiahLocal(item.total)}
          </td>
        </tr>`
          )
          .join('');

  const txRows =
    report.transactions.length === 0
      ? '<tr><td colspan="4" class="muted">Tidak ada transaksi pada periode ini.</td></tr>'
      : report.transactions
          .map((tx) => {
            const dateStr = new Date(tx.created_at).toLocaleDateString('id-ID', {
              day: '2-digit',
              month: 'short',
            });
            const sign = tx.type === 'income' ? '+' : '-';
            return `
        <tr>
          <td>${escapeHtml(dateStr)}</td>
          <td>${escapeHtml(tx.description)}</td>
          <td>${escapeHtml(tx.category)} / ${escapeHtml(tx.payment_method)}</td>
          <td class="num ${tx.type === 'income' ? 'income' : 'expense'}">
            ${sign}${formatRupiahLocal(tx.amount)}
          </td>
        </tr>`;
          })
          .join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Nova Laporan Keuangan</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Roboto", sans-serif; color: #18202C; margin: 28px; }
    h1 { font-size: 18px; margin: 0 0 4px 0; letter-spacing: 0.3px; }
    .sub { color: #475569; font-size: 12px; margin-bottom: 18px; }
    .summary { display: flex; gap: 12px; background: #F3ECE9; border-radius: 12px; padding: 14px; margin-bottom: 22px; }
    .summary-col { flex: 1; }
    .summary-label { font-size: 11px; color: #475569; margin-bottom: 4px; }
    .summary-val { font-size: 15px; font-weight: 700; }
    .income { color: #0F766E; }
    .expense { color: #E11D48; }
    h2 { font-size: 14px; margin: 18px 0 8px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid #E5DCD8; }
    th { color: #475569; font-weight: 600; font-size: 11px; }
    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
    .muted { color: #64748B; text-align: center; padding: 14px; }
    .footer { margin-top: 22px; font-size: 11px; color: #64748B; }
  </style>
</head>
<body>
  <h1>NOVA • LAPORAN KEUANGAN</h1>
  <div class="sub">${escapeHtml(report.periodLabel)} (Confirmed)</div>

  <div class="summary">
    <div class="summary-col">
      <div class="summary-label">Total Income</div>
      <div class="summary-val income">+${formatRupiahLocal(report.totalIncome)}</div>
    </div>
    <div class="summary-col">
      <div class="summary-label">Total Expense</div>
      <div class="summary-val expense">-${formatRupiahLocal(report.totalExpense)}</div>
    </div>
    <div class="summary-col">
      <div class="summary-label">Net Cashflow</div>
      <div class="summary-val">${netDisplay}</div>
    </div>
  </div>

  <h2>Rincian Per Kategori</h2>
  <table>
    <thead>
      <tr>
        <th>Kategori</th>
        <th class="num">Jumlah</th>
        <th class="num">Total</th>
      </tr>
    </thead>
    <tbody>${categoryRows}</tbody>
  </table>

  <h2>Tabel Transaksi Confirmed</h2>
  <table>
    <thead>
      <tr>
        <th>Tanggal</th>
        <th>Deskripsi</th>
        <th>Kategori & Metode</th>
        <th class="num">Nominal</th>
      </tr>
    </thead>
    <tbody>${txRows}</tbody>
  </table>

  <div class="footer">
    Dibuat lokal secara offline di perangkat pada ${escapeHtml(
      report.generatedAt.toLocaleString('id-ID')
    )}.
  </div>
</body>
</html>`;
}

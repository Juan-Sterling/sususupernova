import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import {
  FinancialReportData,
  buildFinancialReportData,
  generateFinancialReportHtml,
  resolveReportRange,
} from './pdf-report-builder';

export { buildFinancialReportData, generateFinancialReportHtml, resolveReportRange };
export type { CategoryBreakdownItem, FinancialReportData } from './pdf-report-builder';

export async function exportFinancialReportPdf(
  report: FinancialReportData,
  action: 'save' | 'share'
): Promise<{ uri?: string; shared: boolean }> {
  const html = generateFinancialReportHtml(report);

  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return { shared: false };
  }

  const { uri } = await Print.printToFileAsync({ html });

  if (action === 'share' && (await Sharing.isAvailableAsync())) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Bagikan Laporan Keuangan Nova (PDF)',
      UTI: 'com.adobe.pdf',
    });
    return { uri, shared: true };
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Simpan Laporan Keuangan Nova (PDF)',
      UTI: 'com.adobe.pdf',
    });
  }

  return { uri, shared: false };
}

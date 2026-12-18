import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNova } from '@/services/NovaContext';
import {
  buildFinancialReportData,
  exportFinancialReportPdf,
} from '@/services/pdf-report';
import { useTheme } from '@/theme/ThemeContext';
import { formatRupiah, radii, spacing, typography } from '@/theme/tokens';
import { ReportPeriod } from '@/types/nova';

interface PdfExportModalProps {
  visible: boolean;
  onClose: () => void;
}

const PERIOD_OPTIONS: Array<{ id: ReportPeriod; label: string }> = [
  { id: 'daily', label: 'Harian' },
  { id: 'weekly', label: 'Mingguan' },
  { id: 'monthly', label: 'Bulanan' },
  { id: 'custom', label: 'Custom' },
];

function toInputDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseInputDateString(val: string, fallback: Date): Date {
  const parsed = new Date(`${val.trim()}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export function PdfExportModal({ visible, onClose }: PdfExportModalProps) {
  const { colors } = useTheme();
  const { transactions } = useNova();

  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [customStart, setCustomStart] = useState<Date>(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );
  const [customEnd, setCustomEnd] = useState<Date>(() => new Date());
  const [pickerTarget, setPickerTarget] = useState<'start' | 'end' | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const report = useMemo(
    () =>
      buildFinancialReportData(transactions, period, {
        customStart,
        customEnd,
      }),
    [transactions, period, customStart, customEnd]
  );

  const handleClose = () => {
    setPreviewMode(false);
    setPickerTarget(null);
    setStatusMessage(null);
    onClose();
  };

  const handleRunPdf = async (action: 'save' | 'share') => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const res = await exportFinancialReportPdf(report, action);
      setStatusMessage(
        res.shared
          ? 'Laporan PDF berhasil dibagikan secara offline.'
          : 'Laporan PDF selesai dibuat secara lokal.'
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Gagal membuat file PDF laporan keuangan.'
      );
    } finally {
      setBusy(false);
    }
  };

  if (previewMode) {
    const netSign = report.netCashflow >= 0 ? '+' : '-';
    return (
      <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
        <SafeAreaView style={[styles.previewContainer, { backgroundColor: colors.bg.primary }]}>
          <View style={[styles.previewHeader, { borderBottomColor: colors.border.subtle }]}>
            <View style={styles.previewTitleRow}>
              <Text style={[styles.title, { color: colors.text.primary }]}>
                Pratinjau Laporan PDF
              </Text>
              <View style={[styles.offlinePill, { backgroundColor: colors.status.successBg }]}>
                <Text style={[styles.offlinePillText, { color: colors.status.successText }]}>
                  Offline PDF
                </Text>
              </View>
            </View>
            <Pressable
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel="Tutup Pratinjau Laporan PDF"
              style={[styles.closeBtn, { backgroundColor: colors.bg.elevated }]}
            >
              <Text style={[styles.closeBtnText, { color: colors.text.primary }]}>Tutup</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.previewScroll}>
            <View style={styles.paperCard}>
              <Text style={styles.paperTitle}>NOVA • LAPORAN KEUANGAN</Text>
              <Text style={styles.paperSub}>{report.periodLabel} (Confirmed)</Text>

              <View style={styles.paperSummary}>
                <View style={styles.paperCol}>
                  <Text style={styles.paperLabel}>Income</Text>
                  <Text style={[styles.paperVal, { color: '#0F766E' }]}>
                    +{formatRupiah(report.totalIncome)}
                  </Text>
                </View>
                <View style={styles.paperCol}>
                  <Text style={styles.paperLabel}>Expense</Text>
                  <Text style={[styles.paperVal, { color: '#E11D48' }]}>
                    -{formatRupiah(report.totalExpense)}
                  </Text>
                </View>
                <View style={styles.paperCol}>
                  <Text style={styles.paperLabel}>Cashflow</Text>
                  <Text style={styles.paperVal}>
                    {netSign}
                    {formatRupiah(Math.abs(report.netCashflow))}
                  </Text>
                </View>
              </View>

              <Text style={styles.paperSectionTitle}>Rincian Per Kategori</Text>
              {report.categoryBreakdown.length === 0 ? (
                <Text style={styles.paperMuted}>Belum ada transaksi pada periode ini.</Text>
              ) : (
                report.categoryBreakdown.map((item) => (
                  <View key={`${item.type}-${item.category}`} style={styles.paperRow}>
                    <Text style={styles.paperRowLeft}>
                      {item.category} ({item.count}x)
                    </Text>
                    <Text style={styles.paperRowRight}>
                      {item.type === 'income' ? '+' : '-'}
                      {formatRupiah(item.total)}
                    </Text>
                  </View>
                ))
              )}

              <Text style={styles.paperSectionTitle}>Tabel Transaksi Confirmed</Text>
              <View style={styles.paperTxBox}>
                {report.transactions.length === 0 ? (
                  <Text style={styles.paperMuted}>Tidak ada transaksi terkonfirmasi.</Text>
                ) : (
                  report.transactions.slice(0, 12).map((tx) => (
                    <View key={tx.id} style={styles.paperRow}>
                      <Text style={styles.paperRowLeft} numberOfLines={1}>
                        {new Date(tx.created_at).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                        })}{' '}
                        • {tx.description} ({tx.payment_method})
                      </Text>
                      <Text
                        style={[
                          styles.paperRowRight,
                          { color: tx.type === 'income' ? '#0F766E' : '#E11D48' },
                        ]}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatRupiah(tx.amount)}
                      </Text>
                    </View>
                  ))
                )}
              </View>

              <Text style={styles.paperFooter}>
                File PDF dibuat lokal di perangkat (expo-print).
              </Text>
            </View>

            {statusMessage && (
              <Text style={[styles.statusText, { color: colors.accent.secondary }]}>
                {statusMessage}
              </Text>
            )}
          </ScrollView>

          <View style={[styles.previewFooter, { borderTopColor: colors.border.subtle }]}>
            <Pressable
              onPress={() => void handleRunPdf('save')}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Simpan PDF"
              style={[
                styles.footerBtn,
                { backgroundColor: colors.bg.surface, borderColor: colors.border.control, borderWidth: 1 },
              ]}
            >
              <Text style={[styles.btnText, { color: colors.text.primary }]}>
                {busy ? 'Memproses...' : 'Simpan PDF'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handleRunPdf('share')}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Bagikan PDF Offline"
              style={[styles.footerBtn, { backgroundColor: colors.accent.secondaryBtn }]}
            >
              <Text style={[styles.btnText, { color: colors.text.onAccent }]}>
                Bagikan PDF (Offline)
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    );
  }

  const netSign = report.netCashflow >= 0 ? '+' : '-';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <Pressable style={styles.dismissArea} onPress={handleClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border.control }]} />
          <Text style={[styles.title, { color: colors.text.primary }]}>
            Ekspor Laporan Keuangan (PDF)
          </Text>
          <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
            Buat rekap transaksi confirmed secara lokal tanpa koneksi internet.
          </Text>

          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.text.secondary }]}>
                Pilih Periode Laporan
              </Text>
              <View style={styles.periodRow}>
                {PERIOD_OPTIONS.map((opt) => {
                  const active = period === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setPeriod(opt.id)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.periodPill,
                        {
                          backgroundColor: active ? colors.accent.primary : colors.bg.elevated,
                          borderColor: active ? colors.accent.primary : colors.border.subtle,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.periodLabel,
                          { color: active ? colors.text.onAccent : colors.text.primary },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {period === 'custom' && (
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.text.secondary }]}>
                  Rentang Tanggal (Custom Date Picker)
                </Text>
                <View style={styles.dateRow}>
                  <View style={styles.dateField}>
                    <Text style={[styles.dateHint, { color: colors.text.secondary }]}>
                      Dari Tanggal
                    </Text>
                    {Platform.OS === 'web' ? (
                      <TextInput
                        value={toInputDateString(customStart)}
                        onChangeText={(txt) =>
                          setCustomStart(parseInputDateString(txt, customStart))
                        }
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={colors.text.secondary}
                        style={[
                          styles.dateInput,
                          {
                            backgroundColor: colors.bg.elevated,
                            color: colors.text.primary,
                            borderColor: colors.border.subtle,
                          },
                        ]}
                      />
                    ) : (
                      <Pressable
                        onPress={() => setPickerTarget('start')}
                        accessibilityRole="button"
                        accessibilityLabel="Pilih tanggal mulai laporan"
                        style={[
                          styles.dateInput,
                          {
                            backgroundColor: colors.bg.elevated,
                            borderColor: colors.border.subtle,
                          },
                        ]}
                      >
                        <Text style={[styles.dateValue, { color: colors.text.primary }]}>
                          {customStart.toLocaleDateString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </Text>
                      </Pressable>
                    )}
                  </View>

                  <View style={styles.dateField}>
                    <Text style={[styles.dateHint, { color: colors.text.secondary }]}>
                      Sampai Tanggal
                    </Text>
                    {Platform.OS === 'web' ? (
                      <TextInput
                        value={toInputDateString(customEnd)}
                        onChangeText={(txt) => setCustomEnd(parseInputDateString(txt, customEnd))}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={colors.text.secondary}
                        style={[
                          styles.dateInput,
                          {
                            backgroundColor: colors.bg.elevated,
                            color: colors.text.primary,
                            borderColor: colors.border.subtle,
                          },
                        ]}
                      />
                    ) : (
                      <Pressable
                        onPress={() => setPickerTarget('end')}
                        accessibilityRole="button"
                        accessibilityLabel="Pilih tanggal akhir laporan"
                        style={[
                          styles.dateInput,
                          {
                            backgroundColor: colors.bg.elevated,
                            borderColor: colors.border.subtle,
                          },
                        ]}
                      >
                        <Text style={[styles.dateValue, { color: colors.text.primary }]}>
                          {customEnd.toLocaleDateString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>

                {pickerTarget && Platform.OS !== 'web' && (
                  <DateTimePicker
                    value={pickerTarget === 'start' ? customStart : customEnd}
                    mode="date"
                    display="default"
                    onChange={(_event, selectedDate) => {
                      const target = pickerTarget;
                      setPickerTarget(null);
                      if (selectedDate) {
                        if (target === 'start') setCustomStart(selectedDate);
                        else setCustomEnd(selectedDate);
                      }
                    }}
                  />
                )}
              </View>
            )}

            <View
              style={[
                styles.summaryBox,
                { backgroundColor: colors.bg.elevated, borderColor: colors.border.subtle },
              ]}
            >
              <Text style={[styles.summaryHeading, { color: colors.text.primary }]}>
                Ringkasan Isi Laporan PDF
              </Text>
              <View style={styles.summaryRow}>
                <View style={styles.summaryCol}>
                  <Text style={[styles.summaryLabel, { color: colors.text.secondary }]}>
                    Total Income
                  </Text>
                  <Text style={[styles.summaryVal, { color: colors.status.successText }]}>
                    +{formatRupiah(report.totalIncome)}
                  </Text>
                </View>
                <View style={styles.summaryCol}>
                  <Text style={[styles.summaryLabel, { color: colors.text.secondary }]}>
                    Total Expense
                  </Text>
                  <Text style={[styles.summaryVal, { color: colors.status.dangerText }]}>
                    -{formatRupiah(report.totalExpense)}
                  </Text>
                </View>
                <View style={styles.summaryCol}>
                  <Text style={[styles.summaryLabel, { color: colors.text.secondary }]}>
                    Net Cashflow
                  </Text>
                  <Text style={[styles.summaryVal, { color: colors.text.primary }]}>
                    {netSign}
                    {formatRupiah(Math.abs(report.netCashflow))}
                  </Text>
                </View>
              </View>
              <Text style={[styles.summaryFootnote, { color: colors.text.secondary }]}>
                Termasuk: Rincian per kategori, {report.transactions.length} transaksi confirmed, dan tanggal cetak lokal (expo-print).
              </Text>
            </View>

            <View style={styles.actions}>
              <Pressable
                onPress={handleClose}
                accessibilityRole="button"
                accessibilityLabel="Batal ekspor PDF"
                style={[styles.cancelBtn, { backgroundColor: colors.bg.elevated }]}
              >
                <Text style={[styles.btnText, { color: colors.text.primary }]}>Batal</Text>
              </Pressable>

              <Pressable
                onPress={() => setPreviewMode(true)}
                accessibilityRole="button"
                accessibilityLabel="Lihat Pratinjau dan Unduh PDF"
                style={[styles.saveBtn, { backgroundColor: colors.accent.primary }]}
              >
                <Text style={[styles.btnText, { color: colors.text.onAccent }]}>
                  Unduh & Bagikan PDF
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  dismissArea: { flex: 1 },
  sheet: {
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
    maxHeight: '88%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
  },
  title: {
    ...typography.heading1,
  },
  subtitle: {
    ...typography.caption,
  },
  form: {
    gap: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    ...typography.caption,
  },
  periodRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  periodPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodLabel: {
    ...typography.caption,
    fontWeight: '700',
  },
  dateRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  dateField: {
    flex: 1,
    gap: 4,
  },
  dateHint: {
    fontSize: 11,
    fontWeight: '600',
  },
  dateInput: {
    minHeight: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  dateValue: {
    ...typography.caption,
    fontWeight: '600',
  },
  summaryBox: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  summaryHeading: {
    ...typography.heading2,
    fontSize: 14,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  summaryCol: {
    flex: 1,
    gap: 2,
  },
  summaryLabel: {
    fontSize: 11,
  },
  summaryVal: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  summaryFootnote: {
    fontSize: 11,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  cancelBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    flex: 2,
    minHeight: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    ...typography.heading2,
    fontSize: 14,
  },
  previewContainer: { flex: 1 },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    gap: spacing.sm,
  },
  previewTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  offlinePill: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  offlinePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  closeBtn: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    ...typography.caption,
    fontWeight: '600',
  },
  previewScroll: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  paperCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  paperTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#18202C',
  },
  paperSub: {
    fontSize: 12,
    color: '#475569',
    marginTop: -8,
  },
  paperSummary: {
    flexDirection: 'row',
    backgroundColor: '#F3ECE9',
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  paperCol: {
    flex: 1,
    gap: 2,
  },
  paperLabel: {
    fontSize: 11,
    color: '#475569',
  },
  paperVal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#18202C',
    fontVariant: ['tabular-nums'],
  },
  paperSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#18202C',
  },
  paperTxBox: {
    backgroundColor: '#F8F5F3',
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  paperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  paperRowLeft: {
    flex: 1,
    fontSize: 12,
    color: '#18202C',
  },
  paperRowRight: {
    fontSize: 12,
    fontWeight: '700',
    color: '#18202C',
    fontVariant: ['tabular-nums'],
  },
  paperMuted: {
    fontSize: 12,
    color: '#64748B',
  },
  paperFooter: {
    fontSize: 11,
    color: '#64748B',
  },
  statusText: {
    ...typography.caption,
    fontWeight: '600',
    textAlign: 'center',
  },
  previewFooter: {
    flexDirection: 'row',
    padding: spacing.lg,
    borderTopWidth: 1,
    gap: spacing.sm,
  },
  footerBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

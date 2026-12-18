import React, { useState } from 'react';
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
import { useNova } from '@/services/NovaContext';
import {
  repoAddTask,
  repoAddTransaction,
  repoAddVaultNote,
} from '@/services/repository';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  PaymentMethod,
} from '@/types/nova';

type QuickAddTab = 'expense' | 'income' | 'task' | 'note';

interface QuickAddOfflineModalProps {
  visible: boolean;
  onClose: () => void;
}

export function QuickAddOfflineModal({ visible, onClose }: QuickAddOfflineModalProps) {
  const { colors } = useTheme();
  const { appMode } = useNova();
  const [tab, setTab] = useState<QuickAddTab>('expense');
  const [amountText, setAmountText] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Food & Drink');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [hourText, setHourText] = useState('18:00');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isFinanceTab = tab === 'expense' || tab === 'income';
  const categories = tab === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTabSwitch = (nextTab: QuickAddTab) => {
    setTab(nextTab);
    setError(null);
    if (nextTab === 'income') {
      setCategory('Transfer Masuk');
      setPaymentMethod('Transfer');
    } else if (nextTab === 'expense') {
      setCategory('Food & Drink');
      setPaymentMethod('Cash');
    }
  };

  const resetAndClose = () => {
    setAmountText('');
    setDescription('');
    setError(null);
    onClose();
  };

  const handleSave = async () => {
    setError(null);
    const trimmedDesc = description.trim();

    if (!trimmedDesc) {
      setError('Mohon isi keterangan atau judul terlebih dahulu.');
      return;
    }

    setSaving(true);
    try {
      if (tab === 'expense' || tab === 'income') {
        const numeric = Number(amountText.replace(/[^\d]/g, ''));
        if (!numeric || numeric <= 0) {
          setError('Masukkan nominal Rupiah yang valid.');
          setSaving(false);
          return;
        }
        await repoAddTransaction(
          {
            amount: numeric,
            type: tab,
            category,
            payment_method: paymentMethod,
            description: trimmedDesc,
            status: 'confirmed',
          },
          appMode
        );
      } else if (tab === 'task') {
        const [hStr, mStr] = hourText.split(':');
        const date = new Date();
        const h = Number(hStr);
        const m = Number(mStr);
        if (!Number.isNaN(h) && !Number.isNaN(m)) {
          date.setHours(Math.min(23, Math.max(0, h)), Math.min(59, Math.max(0, m)), 0, 0);
        }
        await repoAddTask(trimmedDesc, date, appMode);
      } else {
        await repoAddVaultNote(
          {
            title: trimmedDesc.slice(0, 60),
            summary: trimmedDesc,
            source_type: 'Note',
            tags: ['offline-note'],
          },
          appMode
        );
      }

      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan secara lokal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={resetAndClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <Pressable style={styles.dismissArea} onPress={resetAndClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border.control }]} />
          <Text style={[styles.title, { color: colors.text.primary }]}>Catat Offline</Text>

          <View style={[styles.segmentWrap, { backgroundColor: colors.bg.elevated }]}>
            {(
              [
                { id: 'expense', label: 'Pengeluaran' },
                { id: 'income', label: 'Pemasukan' },
                { id: 'task', label: 'Tugas' },
                { id: 'note', label: 'Catatan' },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleTabSwitch(item.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.segmentBtn,
                    active && {
                      backgroundColor:
                        item.id === 'income'
                          ? colors.accent.secondaryBtn
                          : colors.accent.primary,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentLabel,
                      { color: active ? colors.text.onAccent : colors.text.secondary },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            {isFinanceTab && (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: colors.text.secondary }]}>
                    Nominal (Rp)
                  </Text>
                  <TextInput
                    value={amountText}
                    onChangeText={setAmountText}
                    placeholder={tab === 'income' ? '500000' : '25000'}
                    placeholderTextColor={colors.text.secondary}
                    keyboardType="numeric"
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.bg.elevated,
                        color: colors.text.primary,
                        borderColor: colors.border.subtle,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: colors.text.secondary }]}>Kategori</Text>
                  <View style={styles.pillRow}>
                    {categories.map((cat) => {
                      const active = category === cat;
                      return (
                        <Pressable
                          key={cat}
                          onPress={() => setCategory(cat)}
                          style={[
                            styles.pill,
                            {
                              backgroundColor: active
                                ? tab === 'income'
                                  ? colors.accent.secondaryBtn
                                  : colors.accent.primary
                                : colors.bg.elevated,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.pillText,
                              { color: active ? colors.text.onAccent : colors.text.primary },
                            ]}
                          >
                            {cat}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: colors.text.secondary }]}>
                    Metode Bayar
                  </Text>
                  <View style={styles.pillRow}>
                    {PAYMENT_METHODS.map((pm) => {
                      const active = paymentMethod === pm;
                      return (
                        <Pressable
                          key={pm}
                          onPress={() => setPaymentMethod(pm)}
                          style={[
                            styles.pill,
                            {
                              backgroundColor: active
                                ? colors.accent.secondaryBtn
                                : colors.bg.elevated,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.pillText,
                              { color: active ? colors.text.onAccent : colors.text.primary },
                            ]}
                          >
                            {pm}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </>
            )}

            {tab === 'task' && (
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.text.secondary }]}>
                  Jam Jadwal (HH:MM)
                </Text>
                <TextInput
                  value={hourText}
                  onChangeText={setHourText}
                  placeholder="18:00"
                  placeholderTextColor={colors.text.secondary}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bg.elevated,
                      color: colors.text.primary,
                      borderColor: colors.border.subtle,
                    },
                  ]}
                />
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.text.secondary }]}>
                {tab === 'expense'
                  ? 'Keterangan Merchant / Item'
                  : tab === 'income'
                    ? 'Sumber Pemasukan / Keterangan'
                    : tab === 'task'
                      ? 'Judul Agenda / Tugas'
                      : 'Isi Catatan Vault'}
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder={
                  tab === 'expense'
                    ? 'Parkir & Es Teh'
                    : tab === 'income'
                      ? 'Transfer Masuk Freelance'
                      : tab === 'task'
                        ? 'Bayar tagihan internet'
                        : 'Ringkasan ide proyek...'
                }
                placeholderTextColor={colors.text.secondary}
                multiline={tab === 'note'}
                style={[
                  styles.input,
                  tab === 'note' && { minHeight: 88, textAlignVertical: 'top' },
                  {
                    backgroundColor: colors.bg.elevated,
                    color: colors.text.primary,
                    borderColor: colors.border.subtle,
                  },
                ]}
              />
            </View>

            {error && (
              <Text style={[styles.errorText, { color: colors.status.dangerText }]}>{error}</Text>
            )}

            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="Simpan Lokal"
              style={({ pressed }) => [
                styles.submitBtn,
                {
                  backgroundColor:
                    tab === 'income' ? colors.accent.secondaryBtn : colors.accent.primary,
                },
                (pressed || saving) && { opacity: 0.85 },
              ]}
            >
              <Text style={[styles.submitLabel, { color: colors.text.onAccent }]}>
                {saving
                  ? 'Menyimpan...'
                  : appMode === 'guest'
                    ? 'Simpan ke Perangkat (SQLite)'
                    : 'Simpan Lokal (Auto-Sync)'}
              </Text>
            </Pressable>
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
    gap: spacing.md,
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
  segmentWrap: {
    flexDirection: 'row',
    borderRadius: radii.md,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  form: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    ...typography.caption,
  },
  input: {
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 46,
    ...typography.body,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  pill: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    minHeight: 36,
    justifyContent: 'center',
  },
  pillText: {
    ...typography.caption,
    fontWeight: '600',
  },
  errorText: {
    ...typography.caption,
    fontWeight: '600',
  },
  submitBtn: {
    minHeight: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  submitLabel: {
    ...typography.heading2,
  },
});

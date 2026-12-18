import React, { useEffect, useState } from 'react';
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
import { repoUpdateTransaction } from '@/services/repository';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  Transaction,
} from '@/types/nova';

interface EditTransactionModalProps {
  transaction: Transaction | null;
  onClose: () => void;
}

export function EditTransactionModal({ transaction, onClose }: EditTransactionModalProps) {
  const { colors } = useTheme();
  const { appMode } = useNova();
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [amountText, setAmountText] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Food & Drink');
  const [paymentMethod, setPaymentMethod] = useState('QRIS');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (transaction) {
      setTxType(transaction.type);
      setAmountText(String(transaction.amount));
      setDescription(transaction.description);
      setCategory(transaction.category);
      setPaymentMethod(transaction.payment_method);
      setError(null);
    }
  }, [transaction]);

  const categories = txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeChange = (nextType: 'expense' | 'income') => {
    setTxType(nextType);
    const validList: string[] =
      nextType === 'income' ? [...INCOME_CATEGORIES] : [...EXPENSE_CATEGORIES];
    if (!validList.includes(category)) {
      setCategory(nextType === 'income' ? 'Transfer Masuk' : 'Food & Drink');
    }
  };

  const handleSave = async () => {
    if (!transaction) return;
    const numeric = Number(amountText.replace(/[^\d]/g, ''));
    if (!numeric || numeric <= 0) {
      setError('Nominal transaksi harus lebih dari 0.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await repoUpdateTransaction(
        transaction.id,
        {
          amount: numeric,
          type: txType,
          description: description.trim() || transaction.description,
          category,
          payment_method: paymentMethod,
        },
        appMode
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui transaksi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={Boolean(transaction)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border.control }]} />
          <Text style={[styles.title, { color: colors.text.primary }]}>Edit Transaksi</Text>

          <View style={[styles.segmentWrap, { backgroundColor: colors.bg.elevated }]}>
            {(
              [
                { id: 'expense', label: 'Pengeluaran' },
                { id: 'income', label: 'Pemasukan' },
              ] as const
            ).map((opt) => {
              const active = txType === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => handleTypeChange(opt.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.segmentBtn,
                    active && {
                      backgroundColor:
                        opt.id === 'expense' ? colors.accent.primary : colors.accent.secondaryBtn,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentLabel,
                      { color: active ? colors.text.onAccent : colors.text.secondary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.text.secondary }]}>Nominal (Rp)</Text>
              <TextInput
                value={amountText}
                onChangeText={setAmountText}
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
              <Text style={[styles.label, { color: colors.text.secondary }]}>Deskripsi</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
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
                        { backgroundColor: active ? colors.accent.primary : colors.bg.elevated },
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
              <Text style={[styles.label, { color: colors.text.secondary }]}>Metode Bayar</Text>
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

            {error && (
              <Text style={[styles.errorText, { color: colors.status.dangerText }]}>{error}</Text>
            )}

            <View style={styles.actions}>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Batal edit transaksi"
                style={[styles.cancelBtn, { backgroundColor: colors.bg.elevated }]}
              >
                <Text style={[styles.btnText, { color: colors.text.primary }]}>Batal</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleSave()}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Simpan Perubahan transaksi"
                style={[styles.saveBtn, { backgroundColor: colors.accent.primary }]}
              >
                <Text style={[styles.btnText, { color: colors.text.onAccent }]}>
                  {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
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
    ...typography.caption,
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
    minHeight: 38,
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
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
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
  },
});

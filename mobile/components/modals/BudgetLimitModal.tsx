import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNova } from '@/services/NovaContext';
import { repoSavePreferences } from '@/services/repository';
import { useTheme } from '@/theme/ThemeContext';
import { formatRupiah, radii, spacing, typography } from '@/theme/tokens';

interface BudgetLimitModalProps {
  visible: boolean;
  onClose: () => void;
}

const PRESET_AMOUNTS = [
  { label: 'Rp 2 jt', value: 2000000 },
  { label: 'Rp 3 jt', value: 3000000 },
  { label: 'Rp 5 jt', value: 5000000 },
  { label: 'Rp 7,5 jt', value: 7500000 },
];

export function BudgetLimitModal({ visible, onClose }: BudgetLimitModalProps) {
  const { colors } = useTheme();
  const { appMode, preferences } = useNova();

  const [limitText, setLimitText] = useState(String(preferences.monthly_budget_limit || 3000000));
  const [poutWarning, setPoutWarning] = useState(preferences.pout_warning_enabled !== false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setLimitText(String(preferences.monthly_budget_limit || 3000000));
      setPoutWarning(preferences.pout_warning_enabled !== false);
      setError(null);
    }
  }, [visible, preferences]);

  const parsedLimit = Number(limitText.replace(/[^\d]/g, '')) || 0;
  const threshold80 = Math.round(parsedLimit * 0.8);

  const handleSave = async () => {
    if (parsedLimit <= 0) {
      setError('Nominal batas bulanan harus lebih dari Rp 0.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await repoSavePreferences(
        {
          monthly_budget_limit: parsedLimit,
          pout_warning_enabled: poutWarning,
        },
        appMode
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan batas budget.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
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
          <Text style={[styles.title, { color: colors.text.primary }]}>
            Atur Batas Budget Bulanan
          </Text>
          <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
            Tentukan plafon pengeluaran maksimal per bulan. Nova akan memberi peringatan saat pemakaian melewati 80%.
          </Text>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.text.secondary }]}>
              Nominal Batas Bulanan (Rp)
            </Text>
            <TextInput
              value={limitText}
              onChangeText={setLimitText}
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
            <Text style={[styles.label, { color: colors.text.secondary }]}>Pilihan Cepat</Text>
            <View style={styles.chipsRow}>
              {PRESET_AMOUNTS.map((preset) => {
                const active = parsedLimit === preset.value;
                return (
                  <Pressable
                    key={preset.value}
                    onPress={() => setLimitText(String(preset.value))}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.accent.primary : colors.bg.elevated,
                        borderColor: active ? colors.accent.primary : colors.border.subtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? colors.text.onAccent : colors.text.primary },
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View
            style={[
              styles.switchCard,
              { backgroundColor: colors.bg.elevated, borderColor: colors.border.subtle },
            ]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.switchTitle, { color: colors.text.primary }]}>
                Peringatan Pout / Warning (&gt;80%)
              </Text>
              <Text style={[styles.label, { color: colors.text.secondary }]}>
                Aktifkan notifikasi &amp; avatar warning saat pengeluaran melewati {formatRupiah(threshold80)}.
              </Text>
            </View>
            <Switch
              value={poutWarning}
              onValueChange={setPoutWarning}
              trackColor={{ false: colors.bg.primary, true: colors.accent.secondary }}
              thumbColor={colors.text.onAccent}
            />
          </View>

          <Text style={[styles.footnote, { color: colors.text.secondary }]}>
            {appMode === 'guest'
              ? 'Disimpan lokal ke SQLite/MMKV (Guest Mode).'
              : 'Disimpan ke Cloud Firestore (Owner Mode).'}
          </Text>

          {error && (
            <Text style={[styles.errorText, { color: colors.status.dangerText }]}>{error}</Text>
          )}

          <View style={styles.actions}>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Batal ubah batas budget"
              style={[styles.cancelBtn, { backgroundColor: colors.bg.elevated }]}
            >
              <Text style={[styles.btnText, { color: colors.text.primary }]}>Batal</Text>
            </Pressable>

            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="Simpan Batas Budget"
              style={[styles.saveBtn, { backgroundColor: colors.accent.primary }]}
            >
              <Text style={[styles.btnText, { color: colors.text.onAccent }]}>
                {saving ? 'Menyimpan...' : 'Simpan Batas Budget'}
              </Text>
            </Pressable>
          </View>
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
    minHeight: 48,
    ...typography.heading1,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  chip: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    ...typography.caption,
    fontWeight: '700',
  },
  switchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
  },
  switchTitle: {
    ...typography.heading2,
    fontSize: 14,
  },
  footnote: {
    fontSize: 11,
  },
  errorText: {
    ...typography.caption,
    fontWeight: '600',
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
});

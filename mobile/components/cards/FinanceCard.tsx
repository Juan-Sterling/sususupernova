import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { formatRupiah, radii, spacing, typography } from '@/theme/tokens';
import { Transaction } from '@/types/nova';

interface FinanceCardProps {
  transaction: Transaction;
  onEdit?: (tx: Transaction) => void;
  onDelete?: (tx: Transaction) => void;
  onConfirm?: (tx: Transaction) => void;
  onDismiss?: (tx: Transaction) => void;
}

export function FinanceCard({
  transaction,
  onEdit,
  onDelete,
  onConfirm,
  onDismiss,
}: FinanceCardProps) {
  const { colors } = useTheme();
  const isExpense = transaction.type === 'expense';
  const signedAmount = isExpense ? -Math.abs(transaction.amount) : Math.abs(transaction.amount);
  const amountColor = isExpense ? colors.status.dangerText : colors.status.successText;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.bg.surface,
          borderColor: colors.border.subtle,
        },
      ]}
    >
      {(transaction.pendingSync || transaction.status === 'pending') && (
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor:
                transaction.pendingSync || transaction.type === 'expense'
                  ? colors.status.warningBg
                  : colors.status.successBg,
            },
          ]}
        >
          <Text
            style={[
              styles.statusText,
              {
                color:
                  transaction.pendingSync || transaction.type === 'expense'
                    ? colors.status.warningText
                    : colors.status.successText,
              },
            ]}
          >
            {transaction.pendingSync
              ? 'Menunggu Sync'
              : transaction.type === 'income'
                ? 'Pending Income • Belum masuk saldo'
                : 'Pending Expense • Belum potong budget'}
          </Text>
        </View>
      )}

      <View style={styles.headerRow}>
        <View style={styles.metaCol}>
          <Text style={[styles.title, { color: colors.text.primary }]} numberOfLines={2}>
            {transaction.description}
          </Text>
          <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
            {transaction.category} • {transaction.payment_method}
          </Text>
        </View>

        <Text
          style={[
            styles.amount,
            { color: amountColor },
          ]}
        >
          {formatRupiah(signedAmount, true)}
        </Text>
      </View>

      {transaction.status === 'pending' && onConfirm && onDismiss ? (
        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => onConfirm(transaction)}
            accessibilityRole="button"
            accessibilityLabel={`Konfirmasi transaksi ${transaction.description}`}
            style={({ pressed }) => [
              styles.actionBtn,
              { backgroundColor: colors.accent.secondaryBtn },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[styles.actionLabel, { color: colors.text.onAccent }]}>
              Confirm
            </Text>
          </Pressable>

          <Pressable
            onPress={() => onDismiss(transaction)}
            accessibilityRole="button"
            accessibilityLabel={`Abaikan transaksi ${transaction.description}`}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: colors.bg.elevated,
                borderColor: colors.border.control,
                borderWidth: 1,
              },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[styles.actionLabel, { color: colors.text.primary }]}>
              Dismiss
            </Text>
          </Pressable>
        </View>
      ) : (
        (onEdit || onDelete) && (
          <View style={styles.actionsRow}>
            {onEdit && (
              <Pressable
                onPress={() => onEdit(transaction)}
                accessibilityRole="button"
                accessibilityLabel={`Edit transaksi ${transaction.description}`}
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    backgroundColor: colors.bg.elevated,
                    borderColor: colors.border.subtle,
                    borderWidth: 1,
                  },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={[styles.actionLabel, { color: colors.text.primary }]}>
                  Edit
                </Text>
              </Pressable>
            )}
            {onDelete && (
              <Pressable
                onPress={() => onDelete(transaction)}
                accessibilityRole="button"
                accessibilityLabel={`Hapus transaksi ${transaction.description}`}
                style={({ pressed }) => [
                  styles.actionBtn,
                  { backgroundColor: colors.accent.primaryBg },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={[styles.actionLabel, { color: colors.accent.primaryText }]}>
                  Hapus
                </Text>
              </Pressable>
            )}
          </View>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  statusPill: {
    alignSelf: 'flex-start',
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  statusText: {
    ...typography.caption,
    fontWeight: '600',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  metaCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.heading2,
  },
  subtitle: {
    ...typography.caption,
  },
  amount: {
    ...typography.heading2,
    fontVariant: ['tabular-nums'],
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  actionLabel: {
    ...typography.caption,
    fontWeight: '600',
    fontSize: 13,
  },
});

import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { formatRupiah, radii, spacing, typography } from '@/theme/tokens';
import { Subscription } from '@/types/nova';

interface SubscriptionCardProps {
  subscription: Subscription;
  onToggleActive?: (sub: Subscription, nextActive: boolean) => void;
  onRemindH3?: (sub: Subscription) => void;
}

function formatDueDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

export function SubscriptionCard({
  subscription,
  onToggleActive,
  onRemindH3,
}: SubscriptionCardProps) {
  const { colors } = useTheme();
  const cycleLabel = subscription.billing_cycle === 'yearly' ? 'Tahunan' : 'Bulanan';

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
      <View style={styles.topRow}>
        <View style={styles.meta}>
          <Text style={[styles.name, { color: colors.text.primary }]} numberOfLines={1}>
            {subscription.name}
          </Text>
          <Text style={[styles.subline, { color: colors.text.secondary }]}>
            {cycleLabel} • Jatuh tempo {formatDueDate(subscription.next_billing_date)}
          </Text>
        </View>

        <Text style={[styles.amount, { color: colors.text.primary }]}>
          {formatRupiah(subscription.amount)}
        </Text>
      </View>

      <View style={styles.bottomRow}>
        {onRemindH3 ? (
          <Pressable
            onPress={() => onRemindH3(subscription)}
            accessibilityRole="button"
            accessibilityLabel={`Aktifkan pengingat H-${subscription.remind_days_before ?? 3} untuk ${subscription.name}`}
            style={({ pressed }) => [
              styles.remindBtn,
              {
                backgroundColor: colors.bg.elevated,
                borderColor: colors.border.control,
              },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Ionicons
              name="notifications-outline"
              size={16}
              color={colors.text.primary}
            />
            <Text style={[styles.remindText, { color: colors.text.primary }]}>
              Ingatkan H-{subscription.remind_days_before ?? 3}
            </Text>
          </Pressable>
        ) : (
          <View />
        )}

        {onToggleActive && (
          <Switch
            value={subscription.is_active}
            onValueChange={(val) => onToggleActive(subscription, val)}
            trackColor={{
              false: colors.bg.elevated,
              true: colors.accent.secondary,
            }}
            thumbColor={colors.text.onAccent}
            accessibilityLabel={`Toggle aktif langganan ${subscription.name}`}
          />
        )}
      </View>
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
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  meta: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...typography.heading2,
  },
  subline: {
    ...typography.caption,
  },
  amount: {
    ...typography.heading2,
    fontVariant: ['tabular-nums'],
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  remindBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  remindText: {
    ...typography.caption,
    fontWeight: '600',
  },
});

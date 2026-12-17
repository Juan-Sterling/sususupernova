import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';
import { TaskSchedule } from '@/types/nova';

interface ScheduleCardProps {
  task: TaskSchedule;
  onToggle?: (task: TaskSchedule) => void;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function ScheduleCard({ task, onToggle }: ScheduleCardProps) {
  const { colors } = useTheme();
  const timeText = formatTime(task.scheduled_at);

  return (
    <Pressable
      onPress={() => onToggle?.(task)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: task.is_completed }}
      accessibilityLabel={`${task.title}, pukul ${timeText}`}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.bg.surface,
          borderColor: colors.border.subtle,
        },
        pressed && { opacity: 0.8 },
      ]}
    >
      <View
        style={[
          styles.checkbox,
          task.is_completed
            ? {
                backgroundColor: colors.accent.secondaryBtn,
                borderColor: colors.accent.secondaryBtn,
              }
            : {
                backgroundColor: 'transparent',
                borderColor: colors.border.control,
              },
        ]}
      >
        {task.is_completed && (
          <Ionicons name="checkmark" size={14} color={colors.text.onAccent} />
        )}
      </View>

      <View style={styles.titleWrap}>
        <Text
          style={[
            styles.title,
            {
              color: task.is_completed ? colors.text.secondary : colors.text.primary,
              textDecorationLine: task.is_completed ? 'line-through' : 'none',
            },
          ]}
          numberOfLines={2}
        >
          {task.title}
        </Text>
        {task.pendingSync && (
          <Text style={[styles.syncLabel, { color: colors.status.warningText }]}>
            Menunggu Sync
          </Text>
        )}
      </View>

      <Text
        style={[
          styles.time,
          {
            color: task.is_completed ? colors.text.secondary : colors.accent.primaryText,
          },
        ]}
      >
        {timeText}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderRadius: radii.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.body,
    fontWeight: '500',
  },
  syncLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  time: {
    ...typography.caption,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
  },
});

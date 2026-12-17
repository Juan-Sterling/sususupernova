import * as Notifications from 'expo-notifications';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScoreboardCard } from '@/components/cards/ScoreboardCard';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';
import { SportsUpdatePayload } from '@/types/nova';

interface SportsDetailModalProps {
  sports: SportsUpdatePayload | null;
  onClose: () => void;
}

export function SportsDetailModal({ sports, onClose }: SportsDetailModalProps) {
  const { colors } = useTheme();
  const [reminded, setReminded] = useState(false);

  if (!sports) return null;

  const primaryMatch = sports.matches[0];

  const handleScheduleMatchReminder = async () => {
    if (Platform.OS === 'web' || !primaryMatch) {
      setReminded(true);
      return;
    }

    const startMs = new Date(primaryMatch.startTime).getTime();
    const triggerDate =
      !Number.isNaN(startMs) && startMs > Date.now() + 15 * 60 * 1000
        ? new Date(startMs - 15 * 60 * 1000)
        : new Date(Date.now() + 10 * 1000);

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Pertandingan ${sports.league} Segera Dimulai`,
        body: `${primaryMatch.awayTeam} vs ${primaryMatch.homeTeam}`,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
      },
    }).catch(() => {});

    setReminded(true);
  };

  return (
    <Modal visible={Boolean(sports)} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: colors.bg.primary }]}>
        <View style={[styles.header, { borderBottomColor: colors.border.subtle }]}>
          <Text style={[styles.headerTitle, { color: colors.text.primary }]}>
            Detail Pertandingan {sports.league}
          </Text>
          <Pressable
            onPress={() => {
              setReminded(false);
              onClose();
            }}
            accessibilityRole="button"
            accessibilityLabel="Tutup detail pertandingan"
            style={[styles.closeBtn, { backgroundColor: colors.bg.elevated }]}
          >
            <Text style={[styles.closeText, { color: colors.text.primary }]}>Tutup</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {sports.matches.map((match) => (
            <ScoreboardCard key={match.id} league={sports.league} match={match} />
          ))}

          {sports.standings && sports.standings.length > 0 && (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
              ]}
            >
              <Text style={[styles.subTitle, { color: colors.text.primary }]}>
                Klasemen {sports.league}
              </Text>
              {sports.standings.slice(0, 8).map((row) => (
                <View key={row.abbr + row.rank} style={styles.standingRow}>
                  <Text style={[styles.standingTeam, { color: colors.text.primary }]}>
                    {row.rank}. {row.team}
                  </Text>
                  <Text style={[styles.standingRecord, { color: colors.accent.secondary }]}>
                    {row.record}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {primaryMatch && (
            <Pressable
              onPress={handleScheduleMatchReminder}
              accessibilityRole="button"
              accessibilityLabel="Ingatkan Sebelum Laga"
              style={({ pressed }) => [
                styles.remindBtn,
                { backgroundColor: colors.accent.secondaryBtn },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={[styles.remindText, { color: colors.text.onAccent }]}>
                {reminded ? 'Pengingat Laga Dijadwalkan' : 'Ingatkan Sebelum Laga'}
              </Text>
            </Pressable>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: {
    ...typography.heading1,
    flex: 1,
  },
  closeBtn: {
    minHeight: 40,
    minWidth: 64,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  closeText: {
    ...typography.caption,
    fontWeight: '600',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  subTitle: {
    ...typography.heading2,
    marginBottom: spacing.xs,
  },
  standingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  standingTeam: {
    ...typography.body,
    fontSize: 13,
    flex: 1,
  },
  standingRecord: {
    ...typography.caption,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  remindBtn: {
    minHeight: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remindText: {
    ...typography.heading2,
  },
});

import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CharacterAvatar } from '@/components/avatar/CharacterAvatar';
import { ScheduleCard } from '@/components/cards/ScheduleCard';
import { useNova } from '@/services/NovaContext';
import { repoToggleTask } from '@/services/repository';
import { useTheme } from '@/theme/ThemeContext';
import { formatRupiah, radii, spacing, typography } from '@/theme/tokens';

interface BriefingModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenChat: () => void;
}

export function BriefingModal({ visible, onClose, onOpenChat }: BriefingModalProps) {
  const { colors } = useTheme();
  const {
    appMode,
    preferences,
    tasks,
    pendingTransactions,
    upcomingBillsTotal,
    upcomingBillsCount,
    monthlySpent,
    avatarMood,
  } = useNova();
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (!visible && speaking) {
      Speech.stop();
      setSpeaking(false);
    }
  }, [visible, speaking]);

  const greetingHour = new Date().getHours();
  const timeGreeting =
    greetingHour < 11
      ? 'Selamat pagi'
      : greetingHour < 15
        ? 'Selamat siang'
        : greetingHour < 19
          ? 'Selamat sore'
          : 'Selamat malam';

  const openTasks = tasks.filter((t) => !t.is_completed);

  const handleToggleSpeech = () => {
    if (speaking) {
      Speech.stop();
      setSpeaking(false);
      return;
    }

    const lines = [
      `${timeGreeting}, ${preferences.user_greeting || 'Kak'}.`,
      `Hari ini ada ${openTasks.length} tugas yang belum selesai.`,
      pendingTransactions.length > 0
        ? `Ada ${pendingTransactions.length} transaksi QRIS pending menunggu konfirmasi di Vault.`
        : 'Semua transaksi QRIS sudah terkonfirmasi.',
      upcomingBillsCount > 0
        ? `Terdapat ${upcomingBillsCount} tagihan langganan jatuh tempo sebesar ${formatRupiah(upcomingBillsTotal)}.`
        : 'Tidak ada tagihan langganan mendesak minggu ini.',
      `Total pengeluaran bulan ini tercatat ${formatRupiah(monthlySpent)}.`,
    ].join(' ');

    setSpeaking(true);
    Speech.speak(lines, {
      language: 'id-ID',
      rate: 1.0,
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  const todayFormatted = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: colors.bg.primary }]}>
        <View style={[styles.headerCard, { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle }]}>
          <View style={styles.headerTop}>
            <CharacterAvatar
              size={64}
              mood={avatarMood}
              avatarUri={preferences.avatar_uri}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.greetingTitle, { color: colors.text.primary }]}>
                {timeGreeting}, {preferences.user_greeting || 'Kak'}
              </Text>
              <Text style={[styles.caption, { color: colors.text.secondary }]}>
                Briefing • {todayFormatted}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Tutup Briefing"
              style={[styles.closeIcon, { backgroundColor: colors.bg.elevated }]}
            >
              <Ionicons name="close" size={20} color={colors.text.primary} />
            </Pressable>
          </View>

          <Pressable
            onPress={handleToggleSpeech}
            accessibilityRole="button"
            accessibilityLabel={speaking ? 'Hentikan suara briefing' : 'Putar suara briefing'}
            style={({ pressed }) => [
              styles.speechBtn,
              { backgroundColor: colors.bg.elevated, borderColor: colors.border.subtle },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Ionicons
              name={speaking ? 'stop-circle-outline' : 'mic-outline'}
              size={18}
              color={colors.accent.secondary}
            />
            <Text style={[styles.speechText, { color: colors.text.primary }]}>
              {speaking ? 'Hentikan Suara Briefing' : 'Putar Suara Briefing (expo-speech)'}
            </Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.text.secondary }]}>
              AGENDA & TUGAS PRIORITAS ({openTasks.length})
            </Text>
            {openTasks.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle }]}>
                <Text style={[styles.caption, { color: colors.text.secondary }]}>
                  Semua agenda hari ini sudah selesai.
                </Text>
              </View>
            ) : (
              openTasks.slice(0, 4).map((task) => (
                <ScheduleCard
                  key={task.id}
                  task={task}
                  onToggle={(t) => repoToggleTask(t.id, !t.is_completed, appMode).catch(() => {})}
                />
              ))
            )}
          </View>

          <View
            style={[
              styles.summaryCard,
              { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
            ]}
          >
            <Text style={[styles.summaryTitle, { color: colors.text.primary }]}>
              Ringkasan Vault & Tagihan
            </Text>
            <Text style={[styles.bodyText, { color: colors.text.secondary }]}>
              • {pendingTransactions.length} transaksi QRIS pending konfirmasi di Vault
            </Text>
            <Text style={[styles.bodyText, { color: colors.text.secondary }]}>
              • {upcomingBillsCount} tagihan jatuh tempo dalam 7 hari ({formatRupiah(upcomingBillsTotal)})
            </Text>
            <Text style={[styles.bodyText, { color: colors.text.secondary }]}>
              • Pengeluaran bulan ini: {formatRupiah(monthlySpent)} / {formatRupiah(preferences.monthly_budget_limit)}
            </Text>
          </View>
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: colors.border.subtle }]}>
          <Pressable
            onPress={() => {
              onClose();
              onOpenChat();
            }}
            accessibilityRole="button"
            accessibilityLabel={`Buka Chat dengan ${preferences.agent_name}`}
            style={({ pressed }) => [
              styles.ctaBtn,
              { backgroundColor: colors.accent.primary },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[styles.ctaText, { color: colors.text.onAccent }]}>
              Buka Chat dengan {preferences.agent_name}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerCard: {
    margin: spacing.lg,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  greetingTitle: {
    ...typography.heading1,
  },
  caption: {
    ...typography.caption,
  },
  closeIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speechBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  speechText: {
    ...typography.caption,
    fontWeight: '600',
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  sectionLabel: {
    ...typography.caption,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  emptyCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  summaryCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  summaryTitle: {
    ...typography.heading2,
  },
  bodyText: {
    ...typography.body,
    fontSize: 13,
  },
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
  },
  ctaBtn: {
    minHeight: 50,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    ...typography.heading2,
  },
});

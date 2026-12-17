import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CharacterAvatar } from '@/components/avatar/CharacterAvatar';
import { ScheduleCard } from '@/components/cards/ScheduleCard';
import { BudgetGauge } from '@/components/common/BudgetGauge';
import { ScenicHorizon } from '@/components/common/ScenicHorizon';
import { toggleTaskComplete } from '@/services/firebase';
import { useNova } from '@/services/NovaContext';
import { useTheme } from '@/theme/ThemeContext';
import { formatRupiah, radii, spacing, typography } from '@/theme/tokens';

export default function DashboardScreen() {
  const { colors } = useTheme();
  const {
    isConnected,
    isSyncing,
    pendingSyncCount,
    avatarMood,
    preferences,
    monthlySpent,
    budgetUsagePercent,
    upcomingBillsTotal,
    upcomingBillsCount,
    tasks,
    dataLoading,
    dataError,
    setQuickAddVisible,
    setStudioVisible,
    triggerManualSync,
  } = useNova();

  const currentMonthLabel = new Date().toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
  const monthShort = new Date().toLocaleDateString('id-ID', { month: 'long' });
  const favoriteSummary = Object.entries(preferences.favorite_teams ?? {})
    .flatMap(([, list]) => (Array.isArray(list) ? list : []))
    .join(', ');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg.primary }]} edges={['top']}>
      <ScenicHorizon height={128}>
        <View style={styles.heroRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.heroTitle, { color: colors.text.primary }]}>Dashboard</Text>
            <Text
              style={[
                styles.heroSub,
                {
                  color:
                    isSyncing || pendingSyncCount > 0
                      ? colors.status.warningText
                      : colors.text.secondary,
                },
              ]}
            >
              {isSyncing || pendingSyncCount > 0
                ? `Syncing... Mengunggah ${pendingSyncCount} item lokal`
                : isConnected
                  ? `Sync: OK • ${currentMonthLabel}`
                  : `Mode Offline • ${currentMonthLabel}`}
            </Text>
          </View>

          <Pressable
            onPress={() => setStudioVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Buka Character Studio"
            style={styles.avatarTap}
          >
            <CharacterAvatar
              size={44}
              mood={avatarMood}
              avatarUri={preferences.avatar_uri}
            />
          </Pressable>
        </View>
      </ScenicHorizon>

      <ScrollView contentContainerStyle={styles.content}>
        {(isSyncing || pendingSyncCount > 0) && (
          <Pressable
            onPress={() => void triggerManualSync()}
            accessibilityRole="button"
            accessibilityLabel="Sinkronkan item lokal sekarang"
            style={[
              styles.syncBanner,
              { backgroundColor: colors.status.warningBg, borderColor: colors.status.warningText },
            ]}
          >
            <Text style={[styles.syncBannerText, { color: colors.status.warningText }]}>
              Menyinkronkan {pendingSyncCount} item tertunda...
            </Text>
            <Text style={[styles.syncCount, { color: colors.status.warningText }]}>
              Ketuk Sync
            </Text>
          </Pressable>
        )}

        {dataError && (
          <View style={[styles.errorCard, { backgroundColor: colors.status.dangerBg }]}>
            <Text style={[styles.errorText, { color: colors.status.dangerText }]}>
              Gagal memuat data Firestore: {dataError}
            </Text>
          </View>
        )}

        {/* Monthly Budget Card */}
        <View
          style={[
            styles.budgetCard,
            { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
          ]}
        >
          <BudgetGauge percent={budgetUsagePercent} />

          <View style={styles.budgetMeta}>
            <Text style={[styles.caption, { color: colors.text.secondary }]}>
              Budget {monthShort}
            </Text>
            <Text style={[styles.budgetAmount, { color: colors.text.primary }]}>
              {formatRupiah(monthlySpent)}
            </Text>
            <Text style={[styles.caption, { color: colors.text.secondary }]}>
              dari batas {formatRupiah(preferences.monthly_budget_limit)}
            </Text>

            <View style={[styles.upcomingPill, { backgroundColor: colors.status.successBg }]}>
              <Text style={[styles.upcomingText, { color: colors.status.successText }]}>
                Tagihan H-7: {formatRupiah(upcomingBillsTotal)} ({upcomingBillsCount} item)
              </Text>
            </View>
          </View>
        </View>

        {/* Today's Schedule & Tasks */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text.primary }]}>
              Agenda & Tugas Hari Ini
            </Text>
            <Pressable
              onPress={() => setQuickAddVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Tambah tugas atau pengeluaran offline"
              style={[styles.quickAddChip, { backgroundColor: colors.accent.primaryBg }]}
            >
              <Text style={[styles.quickAddChipText, { color: colors.accent.primaryText }]}>
                + Catat Offline
              </Text>
            </Pressable>
          </View>

          {dataLoading ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
              ]}
            >
              <ActivityIndicator size="small" color={colors.accent.secondary} />
              <Text style={[styles.caption, { color: colors.text.secondary }]}>
                Memuat agenda dari Firestore...
              </Text>
            </View>
          ) : tasks.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
              ]}
            >
              <Text style={[styles.caption, { color: colors.text.secondary }]}>
                Belum ada agenda atau tugas. Ketuk + Catat Offline untuk menambahkan.
              </Text>
            </View>
          ) : (
            <View style={styles.taskList}>
              {tasks.map((task) => (
                <ScheduleCard
                  key={task.id}
                  task={task}
                  onToggle={(t) => toggleTaskComplete(t.id, !t.is_completed).catch(() => {})}
                />
              ))}
            </View>
          )}
        </View>

        {/* Favorite Teams */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text.primary }]}>
            Tim Favorit & Skor
          </Text>
          <View
            style={[
              styles.sportsBox,
              { backgroundColor: colors.hero.navy },
            ]}
          >
            <Text style={styles.sportsTitle}>
              Tim Terpantau: {favoriteSummary || 'Belum diatur'}
            </Text>
            <Text style={styles.sportsSub}>
              Tanyakan skor terbaru di tab Agent Chat (chip NBA Scores) untuk menampilkan kartu skor live.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  heroRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  heroTitle: {
    ...typography.heading1,
    fontSize: 22,
  },
  heroSub: {
    ...typography.caption,
  },
  avatarTap: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  syncBannerText: {
    ...typography.caption,
    fontWeight: '600',
  },
  syncCount: {
    ...typography.caption,
    fontWeight: '700',
  },
  errorCard: {
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: {
    ...typography.caption,
    fontWeight: '600',
  },
  budgetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  budgetMeta: {
    flex: 1,
    gap: 4,
  },
  caption: {
    ...typography.caption,
  },
  budgetAmount: {
    ...typography.displayMetric,
  },
  upcomingPill: {
    alignSelf: 'flex-start',
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    marginTop: 4,
  },
  upcomingText: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...typography.heading1,
    fontSize: 16,
  },
  quickAddChip: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    minHeight: 36,
    justifyContent: 'center',
  },
  quickAddChipText: {
    ...typography.caption,
    fontWeight: '700',
  },
  emptyCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  taskList: {
    gap: spacing.sm,
  },
  sportsBox: {
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  sportsTitle: {
    color: '#F4F7F8',
    ...typography.heading2,
  },
  sportsSub: {
    color: '#94A8AB',
    ...typography.caption,
    lineHeight: 18,
  },
});

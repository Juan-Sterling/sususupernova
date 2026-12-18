import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CharacterAvatar } from '@/components/avatar/CharacterAvatar';
import { FinanceCard } from '@/components/cards/FinanceCard';
import { ResearchCard } from '@/components/cards/ResearchCard';
import { SubscriptionCard } from '@/components/cards/SubscriptionCard';
import { logoutUser } from '@/services/firebase';
import { useNova } from '@/services/NovaContext';
import {
  repoDeleteTransaction,
  repoToggleSubscription,
  repoUpdateTransaction,
} from '@/services/repository';
import { scheduleSubscriptionReminders } from '@/services/notification';
import { useTheme } from '@/theme/ThemeContext';
import { formatRupiah, radii, spacing, typography } from '@/theme/tokens';

type VaultFilter = 'All' | 'Pending' | 'Sub' | 'Riset' | 'Memory';

export default function VaultScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const {
    appMode,
    selectAppMode,
    resetGuestSession,
    avatarMood,
    preferences,
    pendingTransactions,
    subscriptions,
    vaultItems,
    setStudioVisible,
    setBudgetLimitVisible,
    setSelectedResearch,
  } = useNova();

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<VaultFilter>('All');

  const q = searchQuery.trim().toLowerCase();

  const filteredPending = useMemo(
    () =>
      pendingTransactions.filter((t) =>
        !q ? true : `${t.description} ${t.payment_method} ${t.category}`.toLowerCase().includes(q)
      ),
    [pendingTransactions, q]
  );

  const filteredSubs = useMemo(
    () =>
      subscriptions.filter((s) =>
        !q ? true : `${s.name} ${s.payment_method}`.toLowerCase().includes(q)
      ),
    [subscriptions, q]
  );

  const filteredVault = useMemo(
    () =>
      vaultItems.filter((v) =>
        !q
          ? true
          : `${v.title} ${v.summary} ${v.tags.join(' ')}`.toLowerCase().includes(q)
      ),
    [vaultItems, q]
  );

  const monthlySubTotal = useMemo(
    () =>
      subscriptions
        .filter((s) => s.is_active)
        .reduce(
          (acc, s) => acc + (s.billing_cycle === 'yearly' ? Math.round(s.amount / 12) : s.amount),
          0
        ),
    [subscriptions]
  );

  const handleResetGuestData = () => {
    const executeReset = () => {
      void resetGuestSession().then(() => {
        router.replace('/welcome');
      });
    };

    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm('Hapus seluruh transaksi, jadwal, langganan, dan Vault lokal secara permanen?')
      ) {
        executeReset();
      }
      return;
    }

    Alert.alert(
      'Hapus Semua Data Lokal?',
      'Seluruh transaksi, jadwal, langganan, dan Vault di perangkat ini akan dihapus permanen.',
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Hapus & Reset', style: 'destructive', onPress: executeReset },
      ]
    );
  };

  const handleSwitchMode = () => {
    const runSwitch = async () => {
      if (appMode === 'owner') {
        await logoutUser().catch(() => {});
      }
      selectAppMode(null);
      router.replace('/welcome');
    };

    if (Platform.OS === 'web') {
      void runSwitch();
      return;
    }

    Alert.alert('Ganti Mode Aplikasi?', 'Kembali ke layar pemilihan Guest Mode / Owner Mode.', [
      { text: 'Batal', style: 'cancel' },
      { text: 'Ganti Mode', onPress: () => void runSwitch() },
    ]);
  };

  const showPending = filter === 'All' || filter === 'Pending';
  const showSubs = filter === 'All' || filter === 'Sub';
  const showRiset = filter === 'All' || filter === 'Riset';
  const showMemory = filter === 'All' || filter === 'Memory';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg.primary }]} edges={['top']}>
      {/* Sticky Header */}
      <View
        style={[
          styles.header,
          { backgroundColor: colors.bg.surface, borderBottomColor: colors.border.subtle },
        ]}
      >
        <View style={styles.headerLeft}>
          <Text style={[styles.headerTitle, { color: colors.text.primary }]}>Memory & Vault</Text>
          <View style={[styles.modeBadge, { backgroundColor: colors.status.successBg }]}>
            <Text style={[styles.modeBadgeText, { color: colors.status.successText }]}>
              {appMode === 'guest' ? 'Local' : 'Cloud'}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => setStudioVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Buka Character Studio"
          style={[styles.studioPill, { backgroundColor: colors.accent.primaryBg }]}
        >
          <Text style={[styles.studioText, { color: colors.accent.primaryText }]}>Studio</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Character Summary Card */}
        <Pressable
          onPress={() => setStudioVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Ubah Persona dan Avatar di Character Studio"
          style={[
            styles.personaCard,
            { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
          ]}
        >
          <CharacterAvatar size={44} mood={avatarMood} avatarUri={preferences.avatar_uri} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.personaTitle, { color: colors.text.primary }]}>
              {preferences.agent_name} • {preferences.persona_tone}
            </Text>
            <Text style={[styles.caption, { color: colors.text.secondary }]}>
              {appMode === 'guest'
                ? 'Mode Lokal (SQLite/MMKV) • Tanpa Cloud'
                : 'Nada bicara: Chic | Swag | Bestie'}
            </Text>
          </View>
        </Pressable>

        {/* Search Input */}
        <View
          style={[
            styles.searchWrap,
            { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={colors.text.secondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Cari catatan, langganan, riset..."
            placeholderTextColor={colors.text.secondary}
            style={[styles.searchInput, { color: colors.text.primary }]}
          />
          {Boolean(searchQuery) && (
            <Pressable
              onPress={() => setSearchQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Bersihkan pencarian"
              style={styles.clearBtn}
            >
              <Ionicons name="close-circle" size={18} color={colors.text.secondary} />
            </Pressable>
          )}
        </View>

        {/* Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillsRow}
        >
          {(
            [
              { id: 'All', label: 'All' },
              {
                id: 'Pending',
                label:
                  pendingTransactions.length > 0
                    ? `Pending (${pendingTransactions.length})`
                    : 'Pending',
              },
              { id: 'Sub', label: 'Sub' },
              { id: 'Riset', label: 'Riset' },
              { id: 'Memory', label: 'Memory' },
            ] as const
          ).map((item) => {
            const active = filter === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setFilter(item.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.accent.primary : colors.bg.elevated,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? colors.text.onAccent : colors.text.primary },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Pending Confirmations Section (Expense & Income separated clearly) */}
        {showPending && (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: colors.text.secondary }]}>
              PENDING CONFIRMATIONS (QRIS & TRANSFER)
            </Text>
            {filteredPending.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
                ]}
              >
                <Text style={[styles.caption, { color: colors.text.secondary }]}>
                  Tidak ada transaksi tertunda.
                </Text>
              </View>
            ) : (
              filteredPending.map((tx) => (
                <FinanceCard
                  key={tx.id}
                  transaction={tx}
                  onConfirm={(item) => {
                    repoUpdateTransaction(item.id, { status: 'confirmed' }, appMode).catch(
                      () => {}
                    );
                  }}
                  onDismiss={(item) => {
                    repoDeleteTransaction(item.id, appMode).catch(() => {});
                  }}
                />
              ))
            )}
          </View>
        )}

        {/* Active Subscriptions */}
        {showSubs && (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: colors.text.secondary }]}>
              ACTIVE SUBSCRIPTIONS ({formatRupiah(monthlySubTotal)}/bln)
            </Text>
            {filteredSubs.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
                ]}
              >
                <Text style={[styles.caption, { color: colors.text.secondary }]}>
                  Belum ada langganan tercatat.
                </Text>
              </View>
            ) : (
              filteredSubs.map((sub) => (
                <SubscriptionCard
                  key={sub.id}
                  subscription={sub}
                  onToggleActive={(s, next) => {
                    repoToggleSubscription(s.id, next, appMode).catch(() => {});
                  }}
                  onRemindH3={() => {
                    scheduleSubscriptionReminders(subscriptions).catch(() => {});
                  }}
                />
              ))
            )}
          </View>
        )}

        {/* Pinned Agent Memory */}
        {showMemory && (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: colors.text.secondary }]}>
              PINNED AGENT MEMORY
            </Text>
            <View
              style={[
                styles.memoryCard,
                { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.memoryTitle, { color: colors.text.primary }]}>
                  Budget Bulanan: {formatRupiah(preferences.monthly_budget_limit)}
                </Text>
                <Text style={[styles.caption, { color: colors.text.secondary }]}>
                  Morning Briefing: {preferences.morning_briefing_time} WIB
                </Text>
              </View>
              <Pressable
                onPress={() => setBudgetLimitVisible(true)}
                accessibilityRole="button"
                accessibilityLabel="Edit Batas Budget Bulanan"
                style={[styles.editBtn, { backgroundColor: colors.bg.elevated }]}
              >
                <Text style={[styles.editBtnText, { color: colors.text.primary }]}>Edit</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Saved Research */}
        {showRiset && (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: colors.text.secondary }]}>
              SAVED RESEARCH ({filteredVault.length})
            </Text>
            {filteredVault.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
                ]}
              >
                <Text style={[styles.caption, { color: colors.text.secondary }]}>
                  Belum ada rangkuman riset tersimpan.
                </Text>
              </View>
            ) : (
              filteredVault.map((item) => (
                <ResearchCard
                  key={item.id}
                  item={item}
                  onPress={(selected) => setSelectedResearch(selected)}
                />
              ))
            )}
          </View>
        )}

        {/* Guest Privacy Reset & Mode Switch */}
        {appMode === 'guest' ? (
          <View
            style={[
              styles.privacyCard,
              { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
            ]}
          >
            <Text style={[styles.memoryTitle, { color: colors.text.primary }]}>
              Zona Privasi Lokal (Guest Mode)
            </Text>
            <Text style={[styles.caption, { color: colors.text.secondary }]}>
              Data tersimpan di perangkat ini saja. Hapus seluruh transaksi, jadwal, dan Vault secara permanen.
            </Text>
            <Pressable
              onPress={handleResetGuestData}
              accessibilityRole="button"
              accessibilityLabel="Hapus Semua Data Lokal dan Reset"
              style={({ pressed }) => [
                styles.resetBtn,
                { backgroundColor: colors.accent.primaryBg },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={[styles.resetBtnText, { color: colors.accent.primaryText }]}>
                Hapus Semua Data Lokal / Reset
              </Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={handleSwitchMode}
            accessibilityRole="button"
            accessibilityLabel="Ganti Mode atau Keluar"
            style={[
              styles.switchModeBtn,
              { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
            ]}
          >
            <Text style={[styles.caption, { color: colors.text.secondary, fontWeight: '600' }]}>
              Keluar / Ganti Mode Aplikasi
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerTitle: {
    ...typography.heading1,
  },
  modeBadge: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  modeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  studioPill: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studioText: {
    ...typography.caption,
    fontWeight: '700',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  personaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.md,
  },
  personaTitle: {
    ...typography.heading2,
  },
  caption: {
    ...typography.caption,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
  },
  clearBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillsRow: {
    gap: spacing.sm,
  },
  filterPill: {
    minHeight: 40,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterText: {
    ...typography.caption,
    fontWeight: '700',
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    ...typography.caption,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  emptyBox: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  memoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  memoryTitle: {
    ...typography.heading2,
  },
  editBtn: {
    minHeight: 40,
    minWidth: 56,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  editBtnText: {
    ...typography.caption,
    fontWeight: '700',
  },
  privacyCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  resetBtn: {
    minHeight: 46,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  resetBtnText: {
    ...typography.caption,
    fontWeight: '700',
  },
  switchModeBtn: {
    minHeight: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CharacterAvatar } from '@/components/avatar/CharacterAvatar';
import { FinanceCard } from '@/components/cards/FinanceCard';
import { ResearchCard } from '@/components/cards/ResearchCard';
import { SubscriptionCard } from '@/components/cards/SubscriptionCard';
import {
  deleteTransaction,
  toggleSubscriptionActive,
  updateTransaction,
} from '@/services/firebase';
import { scheduleSubscriptionReminders } from '@/services/notification';
import { useNova } from '@/services/NovaContext';
import { useTheme } from '@/theme/ThemeContext';
import { formatRupiah, radii, spacing, typography } from '@/theme/tokens';

type VaultFilter = 'All' | 'Pending' | 'Sub' | 'Riset' | 'Memory';

export default function VaultScreen() {
  const { colors } = useTheme();
  const {
    avatarMood,
    preferences,
    pendingTransactions,
    subscriptions,
    vaultItems,
    setStudioVisible,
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
        .reduce((acc, s) => acc + (s.billing_cycle === 'yearly' ? Math.round(s.amount / 12) : s.amount), 0),
    [subscriptions]
  );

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
        <Text style={[styles.headerTitle, { color: colors.text.primary }]}>Memory & Vault</Text>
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
              Nada bicara: Chic | Swag | Bestie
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

        {/* Pending QRIS Section */}
        {showPending && (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: colors.text.secondary }]}>
              PENDING CONFIRMATIONS (QRIS)
            </Text>
            {filteredPending.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
                ]}
              >
                <Text style={[styles.caption, { color: colors.text.secondary }]}>
                  Tidak ada transaksi QRIS tertunda.
                </Text>
              </View>
            ) : (
              filteredPending.map((tx) => (
                <FinanceCard
                  key={tx.id}
                  transaction={tx}
                  onConfirm={(item) => {
                    updateTransaction(item.id, { status: 'confirmed' }).catch(() => {});
                  }}
                  onDismiss={(item) => {
                    deleteTransaction(item.id).catch(() => {});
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
                    toggleSubscriptionActive(s.id, next).catch(() => {});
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
                onPress={() => setStudioVisible(true)}
                accessibilityRole="button"
                accessibilityLabel="Edit Memory dan Budget"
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
  headerTitle: {
    ...typography.heading1,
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
});

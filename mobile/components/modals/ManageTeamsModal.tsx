import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNova } from '@/services/NovaContext';
import { repoSavePreferences } from '@/services/repository';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';

interface ManageTeamsModalProps {
  visible: boolean;
  onClose: () => void;
}

type LeagueKey = 'nba' | 'football' | 'champions';

interface TeamOption {
  code: string;
  name: string;
  league: LeagueKey;
  subtitle: string;
}

const POPULAR_TEAMS: TeamOption[] = [
  { code: 'LAL', name: 'Los Angeles Lakers', league: 'nba', subtitle: 'NBA Western Conference' },
  { code: 'GSW', name: 'Golden State Warriors', league: 'nba', subtitle: 'NBA Western Conference' },
  { code: 'BOS', name: 'Boston Celtics', league: 'nba', subtitle: 'NBA Eastern Conference' },
  { code: 'DEN', name: 'Denver Nuggets', league: 'nba', subtitle: 'NBA Western Conference' },
  { code: 'ARS', name: 'Arsenal', league: 'football', subtitle: 'Premier League' },
  { code: 'LIV', name: 'Liverpool', league: 'football', subtitle: 'Premier League' },
  { code: 'MCI', name: 'Manchester City', league: 'football', subtitle: 'Premier League' },
  { code: 'RMA', name: 'Real Madrid', league: 'champions', subtitle: 'UEFA Champions League' },
  { code: 'FCB', name: 'FC Barcelona', league: 'champions', subtitle: 'UEFA Champions League' },
];

export function ManageTeamsModal({ visible, onClose }: ManageTeamsModalProps) {
  const { colors } = useTheme();
  const { appMode, preferences } = useNova();

  const [activeLeague, setActiveLeague] = useState<LeagueKey>('nba');
  const [searchQuery, setSearchQuery] = useState('');
  const [teamsMap, setTeamsMap] = useState<Record<string, string[]>>({
    nba: ['Lakers'],
    football: ['Arsenal'],
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setTeamsMap(preferences.favorite_teams ?? { nba: [], football: [] });
      setSearchQuery('');
    }
  }, [visible, preferences.favorite_teams]);

  const activeTeamsFlat = useMemo(() => {
    const rows: Array<{ key: string; name: string }> = [];
    for (const [key, list] of Object.entries(teamsMap)) {
      if (!Array.isArray(list)) continue;
      for (const name of list) {
        rows.push({ key, name });
      }
    }
    return rows;
  }, [teamsMap]);

  const popularForLeague = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return POPULAR_TEAMS.filter((t) => {
      if (!q && t.league !== activeLeague) return false;
      const matchesQ =
        !q || `${t.code} ${t.name} ${t.subtitle}`.toLowerCase().includes(q);
      const alreadyAdded = activeTeamsFlat.some(
        (a) =>
          a.name.toLowerCase() === t.name.toLowerCase() ||
          t.name.toLowerCase().includes(a.name.toLowerCase())
      );
      return matchesQ && !alreadyAdded;
    });
  }, [activeLeague, searchQuery, activeTeamsFlat]);

  const handleAddTeam = (leagueKey: string, teamName: string) => {
    const targetKey = leagueKey === 'champions' ? 'football' : leagueKey;
    setTeamsMap((prev) => {
      const current = Array.isArray(prev[targetKey]) ? prev[targetKey] : [];
      if (current.some((item) => item.toLowerCase() === teamName.toLowerCase())) {
        return prev;
      }
      return {
        ...prev,
        [targetKey]: [...current, teamName],
      };
    });
  };

  const handleRemoveTeam = (leagueKey: string, teamName: string) => {
    setTeamsMap((prev) => {
      const current = Array.isArray(prev[leagueKey]) ? prev[leagueKey] : [];
      return {
        ...prev,
        [leagueKey]: current.filter((item) => item !== teamName),
      };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await repoSavePreferences({ favorite_teams: teamsMap }, appMode);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: colors.bg.primary }]}>
        <View style={[styles.header, { borderBottomColor: colors.border.subtle }]}>
          <View style={styles.headerLeft}>
            <Text style={[styles.headerTitle, { color: colors.text.primary }]}>
              Kelola Tim Favorit
            </Text>
            <View style={[styles.badge, { backgroundColor: colors.status.successBg }]}>
              <Text style={[styles.badgeText, { color: colors.status.successText }]}>
                NBA &amp; Bola
              </Text>
            </View>
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Tutup Kelola Tim Favorit"
            style={[styles.closeBtn, { backgroundColor: colors.bg.elevated }]}
          >
            <Text style={[styles.closeText, { color: colors.text.primary }]}>Tutup</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
              placeholder="Cari tim NBA atau bola (BOS, LAL, ARS)..."
              placeholderTextColor={colors.text.secondary}
              style={[styles.searchInput, { color: colors.text.primary }]}
            />
          </View>

          <View style={styles.leagueRow}>
            {(
              [
                { id: 'nba', label: 'NBA' },
                { id: 'football', label: 'Premier League' },
                { id: 'champions', label: 'Champions' },
              ] as const
            ).map((league) => {
              const active = activeLeague === league.id;
              return (
                <Pressable
                  key={league.id}
                  onPress={() => setActiveLeague(league.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.leaguePill,
                    {
                      backgroundColor: active ? colors.accent.primary : colors.bg.surface,
                      borderColor: active ? colors.accent.primary : colors.border.subtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.leagueText,
                      { color: active ? colors.text.onAccent : colors.text.primary },
                    ]}
                  >
                    {league.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.text.secondary }]}>
              Tim Favorit Aktif (agent_memory)
            </Text>
            {activeTeamsFlat.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
                ]}
              >
                <Text style={[styles.caption, { color: colors.text.secondary }]}>
                  Belum ada tim favorit dipilih.
                </Text>
              </View>
            ) : (
              activeTeamsFlat.map((entry) => (
                <View
                  key={`${entry.key}-${entry.name}`}
                  style={[
                    styles.teamCard,
                    { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.teamName, { color: colors.text.primary }]}>
                      {entry.name}
                    </Text>
                    <Text style={[styles.caption, { color: colors.text.secondary }]}>
                      {entry.key.toUpperCase()} • Pengingat laga &amp; skor otomatis
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleRemoveTeam(entry.key, entry.name)}
                    accessibilityRole="button"
                    accessibilityLabel={`Hapus ${entry.name}`}
                    style={[styles.removeBtn, { backgroundColor: colors.accent.primaryBg }]}
                  >
                    <Text style={[styles.removeText, { color: colors.accent.primaryText }]}>
                      Hapus
                    </Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.text.secondary }]}>
              Tambah Tim Populer
            </Text>

            {popularForLeague.map((team) => (
              <View
                key={team.code}
                style={[
                  styles.teamCard,
                  { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.teamName, { color: colors.text.primary }]}>
                    {team.code} • {team.name}
                  </Text>
                  <Text style={[styles.caption, { color: colors.text.secondary }]}>
                    {team.subtitle}
                  </Text>
                </View>
                <Pressable
                  onPress={() => handleAddTeam(team.league, team.name)}
                  accessibilityRole="button"
                  accessibilityLabel={`Tambah ${team.name}`}
                  style={[styles.addBtn, { backgroundColor: colors.accent.secondaryBtn }]}
                >
                  <Text style={[styles.addText, { color: colors.text.onAccent }]}>+ Tambah</Text>
                </Pressable>
              </View>
            ))}

            {Boolean(searchQuery.trim()) && popularForLeague.length === 0 && (
              <Pressable
                onPress={() => {
                  handleAddTeam(activeLeague, searchQuery.trim());
                  setSearchQuery('');
                }}
                style={[styles.addCustomBtn, { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle }]}
              >
                <Text style={[styles.teamName, { color: colors.accent.secondary }]}>
                  + Tambah &quot;{searchQuery.trim()}&quot; ke daftar favorit
                </Text>
              </Pressable>
            )}
          </View>

          <Text style={[styles.caption, { color: colors.text.secondary }]}>
            Tips: Bisa juga lewat Chat dengan ketik &quot;Tambah Celtics ke tim favorit NBA&quot;.
          </Text>
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: colors.border.subtle }]}>
          <Pressable
            onPress={() => void handleSave()}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="Simpan Tim Favorit"
            style={[styles.saveBtn, { backgroundColor: colors.accent.primary }]}
          >
            <Text style={[styles.saveText, { color: colors.text.onAccent }]}>
              {saving ? 'Menyimpan...' : 'Simpan Tim Favorit'}
            </Text>
          </Pressable>
        </View>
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerTitle: {
    ...typography.heading1,
  },
  badge: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  closeBtn: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    ...typography.caption,
    fontWeight: '600',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
  },
  leagueRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  leaguePill: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leagueText: {
    ...typography.caption,
    fontWeight: '700',
  },
  section: {
    gap: spacing.sm,
  },
  sectionLabel: {
    ...typography.caption,
    fontWeight: '700',
  },
  emptyBox: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  teamCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.md,
  },
  teamName: {
    ...typography.heading2,
    fontSize: 14,
  },
  caption: {
    ...typography.caption,
  },
  removeBtn: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: {
    ...typography.caption,
    fontWeight: '700',
  },
  addBtn: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: {
    ...typography.caption,
    fontWeight: '700',
  },
  addCustomBtn: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    alignItems: 'center',
  },
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
  },
  saveBtn: {
    minHeight: 50,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    ...typography.heading2,
  },
});

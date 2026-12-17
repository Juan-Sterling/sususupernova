import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNova } from '@/services/NovaContext';
import { useTheme } from '@/theme/ThemeContext';
import { formatRupiah, radii, spacing, typography } from '@/theme/tokens';
import { KnowledgeVaultItem } from '@/types/nova';

interface ResearchDetailModalProps {
  item: KnowledgeVaultItem | null;
  onClose: () => void;
}

export function ResearchDetailModal({ item, onClose }: ResearchDetailModalProps) {
  const { colors } = useTheme();
  const { preferences, monthlySpent } = useNova();

  if (!item) return null;

  const remainingBudget = Math.max(0, preferences.monthly_budget_limit - monthlySpent);
  const currentMonthName = new Date().toLocaleDateString('id-ID', { month: 'long' });

  const handleOpenUrl = () => {
    if (item.source_url) {
      Linking.openURL(item.source_url).catch(() => {});
    }
  };

  return (
    <Modal visible={Boolean(item)} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: colors.bg.primary }]}>
        <View style={[styles.header, { borderBottomColor: colors.border.subtle }]}>
          <Text style={[styles.headerTitle, { color: colors.text.primary }]}>
            Research & Share Sheet
          </Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Tutup detail riset"
            style={[styles.closeBtn, { backgroundColor: colors.bg.elevated }]}
          >
            <Text style={[styles.closeText, { color: colors.text.primary }]}>Tutup</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {Boolean(item.source_url) && (
            <View style={[styles.urlPill, { backgroundColor: colors.status.successBg }]}>
              <Text style={[styles.urlText, { color: colors.status.successText }]} numberOfLines={1}>
                {item.source_url}
              </Text>
            </View>
          )}

          <View
            style={[
              styles.card,
              { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
            ]}
          >
            <View style={styles.metaRow}>
              <View style={styles.sourceWrap}>
                <Ionicons
                  name={
                    item.source_type === 'YouTube'
                      ? 'logo-youtube'
                      : item.source_type === 'Article'
                        ? 'globe-outline'
                        : 'document-text-outline'
                  }
                  size={16}
                  color={colors.accent.primaryText}
                />
                <Text style={[styles.sourceLabel, { color: colors.accent.primaryText }]}>
                  {item.source_type}
                </Text>
              </View>

              <View style={styles.tagsWrap}>
                {item.tags.slice(0, 3).map((tag) => (
                  <View key={tag} style={[styles.tagPill, { backgroundColor: colors.bg.elevated }]}>
                    <Text style={[styles.tagText, { color: colors.text.secondary }]}>{tag}</Text>
                  </View>
                ))}
              </View>
            </View>

            <Text style={[styles.title, { color: colors.text.primary }]}>{item.title}</Text>
            <Text style={[styles.summary, { color: colors.text.secondary }]}>{item.summary}</Text>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
            ]}
          >
            <Text style={[styles.subTitle, { color: colors.text.primary }]}>
              Konteks Budget Bulanan
            </Text>
            <Text style={[styles.summary, { color: colors.text.secondary }]}>
              • Sisa budget {currentMonthName}: {formatRupiah(remainingBudget)}
            </Text>
            <Text style={[styles.summary, { color: colors.text.secondary }]}>
              • Terpakai bulan ini: {formatRupiah(monthlySpent)} dari {formatRupiah(preferences.monthly_budget_limit)}
            </Text>
          </View>
        </ScrollView>

        {Boolean(item.source_url) && (
          <View style={[styles.footer, { borderTopColor: colors.border.subtle }]}>
            <Pressable
              onPress={handleOpenUrl}
              accessibilityRole="link"
              accessibilityLabel={`Buka tautan asli ${item.source_type}`}
              style={({ pressed }) => [
                styles.openBtn,
                { backgroundColor: colors.accent.primary },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={[styles.openText, { color: colors.text.onAccent }]}>
                Buka Tautan Asli ({item.source_type})
              </Text>
            </Pressable>
          </View>
        )}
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
  urlPill: {
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  urlText: {
    ...typography.caption,
    fontWeight: '600',
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sourceWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sourceLabel: {
    ...typography.caption,
    fontWeight: '700',
  },
  tagsWrap: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  tagPill: {
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  tagText: {
    ...typography.caption,
  },
  title: {
    ...typography.heading1,
  },
  subTitle: {
    ...typography.heading2,
  },
  summary: {
    ...typography.body,
  },
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
  },
  openBtn: {
    minHeight: 50,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openText: {
    ...typography.heading2,
  },
});

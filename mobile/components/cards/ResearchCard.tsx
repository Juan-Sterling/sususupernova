import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';
import { KnowledgeVaultItem } from '@/types/nova';

interface ResearchCardProps {
  item: KnowledgeVaultItem;
  onPress?: (item: KnowledgeVaultItem) => void;
}

export function ResearchCard({ item, onPress }: ResearchCardProps) {
  const { colors } = useTheme();
  const sourceIcon: keyof typeof Ionicons.glyphMap =
    item.source_type === 'YouTube'
      ? 'logo-youtube'
      : item.source_type === 'Article'
        ? 'globe-outline'
        : 'document-text-outline';

  return (
    <Pressable
      onPress={() => onPress?.(item)}
      accessibilityRole="button"
      accessibilityLabel={`Buka ringkasan riset ${item.title}`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.bg.surface,
          borderColor: colors.border.subtle,
        },
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.sourceWrap}>
          <Ionicons name={sourceIcon} size={15} color={colors.accent.primaryText} />
          <Text style={[styles.sourceText, { color: colors.accent.primaryText }]}>
            {item.source_type}
          </Text>
        </View>

        {item.tags.length > 0 && (
          <View style={[styles.tagPill, { backgroundColor: colors.bg.elevated }]}>
            <Text style={[styles.tagText, { color: colors.text.secondary }]} numberOfLines={1}>
              {item.tags[0]}
            </Text>
          </View>
        )}
      </View>

      <Text style={[styles.title, { color: colors.text.primary }]} numberOfLines={2}>
        {item.title}
      </Text>

      <Text style={[styles.summary, { color: colors.text.secondary }]} numberOfLines={3}>
        {item.summary}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  headerRow: {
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
  sourceText: {
    ...typography.caption,
    fontWeight: '600',
  },
  tagPill: {
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    maxWidth: 140,
  },
  tagText: {
    ...typography.caption,
  },
  title: {
    ...typography.heading2,
  },
  summary: {
    ...typography.body,
    fontSize: 13,
    lineHeight: 19,
  },
});

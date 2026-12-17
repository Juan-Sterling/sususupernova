import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { spacing, typography } from '@/theme/tokens';

interface OfflineBannerProps {
  visible: boolean;
}

export function OfflineBanner({ visible }: OfflineBannerProps) {
  const { colors } = useTheme();
  if (!visible) return null;

  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: colors.status.dangerBg, borderBottomColor: colors.border.subtle },
      ]}
      accessibilityLiveRegion="polite"
    >
      <Ionicons name="cloud-offline-outline" size={16} color={colors.status.dangerText} />
      <Text style={[styles.text, { color: colors.status.dangerText }]}>
        Offline, fitur AI dikunci sementara
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
  text: {
    ...typography.caption,
    fontWeight: '600',
  },
});

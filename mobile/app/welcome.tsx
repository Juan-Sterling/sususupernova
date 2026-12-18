import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CharacterAvatar } from '@/components/avatar/CharacterAvatar';
import { ScenicHorizon } from '@/components/common/ScenicHorizon';
import { getStoredOnboardingCompleted } from '@/services/mmkv';
import { useNova } from '@/services/NovaContext';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';

export default function WelcomeScreen() {
  const { colors } = useTheme();
  const { selectAppMode, user } = useNova();
  const router = useRouter();

  const handleSelectGuest = () => {
    selectAppMode('guest');
    if (getStoredOnboardingCompleted()) {
      router.replace('/(tabs)/chat');
    } else {
      router.replace('/onboarding');
    }
  };

  const handleSelectOwner = () => {
    selectAppMode('owner');
    if (user) {
      router.replace('/(tabs)/chat');
    } else {
      router.replace('/login');
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg.primary }]}>
      <ScenicHorizon height={176}>
        <View style={styles.heroAvatar}>
          <CharacterAvatar size={56} mood="cheerful" />
        </View>
      </ScenicHorizon>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.headerBlock}>
          <Text style={[styles.title, { color: colors.text.primary }]}>Pilih Mode Nova</Text>
          <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
            Mulai langsung di perangkat ini tanpa akun, atau masuk sebagai pemilik untuk sinkronisasi cloud.
          </Text>
        </View>

        <View
          style={[
            styles.modeCard,
            { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
          ]}
        >
          <View style={styles.cardHeader}>
            <Ionicons name="shield-checkmark-outline" size={20} color={colors.accent.secondary} />
            <Text style={[styles.cardTitle, { color: colors.text.primary }]}>
              Guest Mode (100% Lokal)
            </Text>
          </View>
          <Text style={[styles.cardDesc, { color: colors.text.secondary }]}>
            Tanpa login. Seluruh data hanya hidup di SQLite/MMKV perangkat dan terhapus otomatis saat aplikasi di-uninstall.
          </Text>
          <Pressable
            onPress={handleSelectGuest}
            accessibilityRole="button"
            accessibilityLabel="Mulai di Perangkat Ini dengan Guest Mode"
            style={({ pressed }) => [
              styles.ctaBtn,
              { backgroundColor: colors.accent.secondaryBtn },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[styles.ctaText, { color: colors.text.onAccent }]}>
              Mulai di Perangkat Ini
            </Text>
          </Pressable>
        </View>

        <View
          style={[
            styles.modeCard,
            { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
          ]}
        >
          <View style={styles.ownerHeaderRow}>
            <Text style={[styles.cardTitle, { color: colors.text.primary }]}>
              Owner Mode (Cloud Sync)
            </Text>
            <View style={[styles.uidBadge, { backgroundColor: colors.accent.primaryBg }]}>
              <Text style={[styles.uidBadgeText, { color: colors.accent.primaryText }]}>
                OWNER_UID
              </Text>
            </View>
          </View>
          <Text style={[styles.cardDesc, { color: colors.text.secondary }]}>
            Masuk dengan akun Google pemilik untuk sinkronisasi real-time ke Cloud Firestore.
          </Text>
          <Pressable
            onPress={handleSelectOwner}
            accessibilityRole="button"
            accessibilityLabel="Login Pemilik untuk Owner Mode"
            style={({ pressed }) => [
              styles.ctaBtn,
              { backgroundColor: colors.accent.primary },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[styles.ctaText, { color: colors.text.onAccent }]}>Login Pemilik</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  heroAvatar: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  headerBlock: {
    gap: spacing.xs,
  },
  title: {
    ...typography.displayMetric,
  },
  subtitle: {
    ...typography.body,
  },
  modeCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  ownerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    ...typography.heading2,
    flexShrink: 1,
  },
  uidBadge: {
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  uidBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardDesc: {
    ...typography.caption,
    lineHeight: 18,
  },
  ctaBtn: {
    minHeight: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    ...typography.heading2,
  },
});

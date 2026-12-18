import { Ionicons } from '@expo/vector-icons';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Linking,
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
import { ScenicHorizon } from '@/components/common/ScenicHorizon';
import { setStoredOnboardingCompleted } from '@/services/mmkv';
import { useNova } from '@/services/NovaContext';
import { repoSavePreferences } from '@/services/repository';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';
import { PersonaTone } from '@/types/nova';

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const { appMode, preferences } = useNova();
  const router = useRouter();

  const [greeting, setGreeting] = useState(preferences.user_greeting || 'Kak');
  const [budgetText, setBudgetText] = useState(String(preferences.monthly_budget_limit || 3000000));
  const [tone, setTone] = useState<PersonaTone>(preferences.persona_tone || 'chic_energetic');

  const [notifAccessGranted, setNotifAccessGranted] = useState(false);
  const [alarmGranted, setAlarmGranted] = useState(false);
  const [batteryGranted, setBatteryGranted] = useState(false);

  const handleOpenNotificationAccess = async () => {
    if (Platform.OS === 'android') {
      await IntentLauncher.startActivityAsync(
        'android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS'
      ).catch(() => Linking.openSettings().catch(() => {}));
    }
    setNotifAccessGranted(true);
  };

  const handleRequestNotificationsAndAlarm = async () => {
    if (Platform.OS !== 'web') {
      const res = await Notifications.requestPermissionsAsync();
      setAlarmGranted(res.status === 'granted');
      if (Platform.OS === 'android' && res.status !== 'granted') {
        await Linking.openSettings().catch(() => {});
      }
    } else {
      setAlarmGranted(true);
    }
  };

  const handleOpenBatterySettings = async () => {
    if (Platform.OS === 'android') {
      await IntentLauncher.startActivityAsync(
        'android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS'
      ).catch(() => Linking.openSettings().catch(() => {}));
    }
    setBatteryGranted(true);
  };

  const handleContinue = async () => {
    if (appMode === 'guest') {
      const parsedBudget = Number(budgetText.replace(/[^\d]/g, '')) || 3000000;
      await repoSavePreferences(
        {
          user_greeting: greeting.trim() || 'Kak',
          monthly_budget_limit: parsedBudget,
          persona_tone: tone,
        },
        'guest'
      ).catch(() => {});
    }

    setStoredOnboardingCompleted(true);
    router.replace('/(tabs)/chat');
  };

  const renderPermissionRow = (params: {
    icon: keyof typeof Ionicons.glyphMap;
    iconColor: string;
    title: string;
    desc: string;
    granted: boolean;
    onPress: () => void;
  }) => (
    <View
      style={[
        styles.permCard,
        { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
      ]}
    >
      <Ionicons name={params.icon} size={22} color={params.iconColor} />
      <View style={styles.permMeta}>
        <Text style={[styles.permTitle, { color: colors.text.primary }]}>{params.title}</Text>
        <Text style={[styles.permDesc, { color: colors.text.secondary }]}>{params.desc}</Text>
      </View>
      <Pressable
        onPress={params.onPress}
        accessibilityRole="button"
        accessibilityLabel={`Atur izin ${params.title}`}
        style={({ pressed }) => [
          styles.permBtn,
          {
            backgroundColor: params.granted ? colors.status.successBg : colors.bg.elevated,
            borderColor: params.granted ? colors.accent.secondary : colors.border.subtle,
          },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Text
          style={[
            styles.permBtnText,
            { color: params.granted ? colors.status.successText : colors.text.primary },
          ]}
        >
          {params.granted ? 'Aktif' : 'Atur Izin'}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg.primary }]}>
      <ScenicHorizon height={164}>
        <View style={styles.heroAvatar}>
          <CharacterAvatar size={54} mood="cheerful" />
        </View>
      </ScenicHorizon>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.headerBlock}>
          <Text style={[styles.title, { color: colors.text.primary }]}>
            {appMode === 'guest' ? 'Setup Guest & Izin Sideload' : 'Setup Izin Sistem'}
          </Text>
          <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
            {appMode === 'guest'
              ? 'Isi profil lokal lalu ikuti panduan izin Android 13+ di Samsung One UI.'
              : 'Aktifkan izin Samsung One UI agar Nova menangkap notifikasi QRIS dan pengingat tagihan tepat waktu.'}
          </Text>
        </View>

        {appMode === 'guest' && (
          <View
            style={[
              styles.profileCard,
              { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
            ]}
          >
            <Text style={[styles.profileTitle, { color: colors.text.secondary }]}>
              Profil Lokal (Guest Mode)
            </Text>

            <View style={styles.profileRow}>
              <View style={styles.profileField}>
                <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>
                  Panggilan
                </Text>
                <TextInput
                  value={greeting}
                  onChangeText={setGreeting}
                  placeholder="Kak"
                  placeholderTextColor={colors.text.secondary}
                  style={[
                    styles.miniInput,
                    {
                      backgroundColor: colors.bg.elevated,
                      color: colors.text.primary,
                      borderColor: colors.border.subtle,
                    },
                  ]}
                />
              </View>

              <View style={styles.profileField}>
                <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>
                  Budget / Bln (Rp)
                </Text>
                <TextInput
                  value={budgetText}
                  onChangeText={setBudgetText}
                  keyboardType="numeric"
                  placeholder="3000000"
                  placeholderTextColor={colors.text.secondary}
                  style={[
                    styles.miniInput,
                    {
                      backgroundColor: colors.bg.elevated,
                      color: colors.text.primary,
                      borderColor: colors.border.subtle,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={styles.toneRow}>
              {(
                [
                  { id: 'chic_energetic', label: 'Chic' },
                  { id: 'cool_swag', label: 'Swag' },
                  { id: 'casual_bestie', label: 'Bestie' },
                ] as const
              ).map((item) => {
                const active = tone === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setTone(item.id)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.toneChip,
                      {
                        backgroundColor: active ? colors.accent.secondaryBtn : colors.bg.elevated,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.toneText,
                        { color: active ? colors.text.onAccent : colors.text.primary },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        <View style={styles.list}>
          {renderPermissionRow({
            icon: 'notifications-outline',
            iconColor: colors.accent.secondary,
            title: '1. Restricted Settings & Notification Access',
            desc: 'App Info > ⋮ > Izinkan setelan terbatas (APK) untuk auto-capture QRIS',
            granted: notifAccessGranted,
            onPress: handleOpenNotificationAccess,
          })}

          {renderPermissionRow({
            icon: 'shield-outline',
            iconColor: colors.accent.secondary,
            title: '2. Notifications & Exact Alarm',
            desc: 'Pengingat tagihan langganan H-3 dan H-0',
            granted: alarmGranted,
            onPress: handleRequestNotificationsAndAlarm,
          })}

          {renderPermissionRow({
            icon: 'battery-charging-outline',
            iconColor: colors.status.warningText,
            title: '3. Battery Optimization (Unrestricted)',
            desc: 'Samsung One UI: Pilih Unrestricted',
            granted: batteryGranted,
            onPress: handleOpenBatterySettings,
          })}
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: colors.border.subtle }]}>
        <Pressable
          onPress={handleContinue}
          accessibilityRole="button"
          accessibilityLabel="Lanjut ke Nova"
          style={({ pressed }) => [
            styles.ctaBtn,
            { backgroundColor: colors.accent.primary },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={[styles.ctaText, { color: colors.text.onAccent }]}>Lanjut ke Nova</Text>
        </Pressable>
      </View>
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
  content: {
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
  profileCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.md,
  },
  profileTitle: {
    ...typography.caption,
    fontWeight: '700',
  },
  profileRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  profileField: {
    flex: 1,
    gap: 4,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  miniInput: {
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    minHeight: 40,
    ...typography.body,
    fontSize: 13,
  },
  toneRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  toneChip: {
    flex: 1,
    minHeight: 36,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toneText: {
    ...typography.caption,
    fontWeight: '700',
  },
  list: {
    gap: spacing.md,
  },
  permCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  permMeta: {
    flex: 1,
    gap: 2,
  },
  permTitle: {
    ...typography.heading2,
    fontSize: 14,
  },
  permDesc: {
    ...typography.caption,
  },
  permBtn: {
    minHeight: 40,
    minWidth: 74,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permBtnText: {
    ...typography.caption,
    fontWeight: '700',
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

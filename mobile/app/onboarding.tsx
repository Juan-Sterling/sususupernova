import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CharacterAvatar } from '@/components/avatar/CharacterAvatar';
import { ScenicHorizon } from '@/components/common/ScenicHorizon';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';

const ONBOARDING_KEY = 'nova_onboarding_completed';

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const router = useRouter();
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
    await AsyncStorage.setItem(ONBOARDING_KEY, 'true').catch(() => {});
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

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerBlock}>
          <Text style={[styles.title, { color: colors.text.primary }]}>Setup Izin Sistem</Text>
          <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
            Aktifkan izin Samsung One UI agar Nova menangkap notifikasi QRIS dan pengingat tagihan tepat waktu.
          </Text>
        </View>

        <View style={styles.list}>
          {renderPermissionRow({
            icon: 'notifications-outline',
            iconColor: colors.accent.secondary,
            title: 'Notification Access',
            desc: 'Auto-capture QRIS myBCA, GoPay, OVO, DANA',
            granted: notifAccessGranted,
            onPress: handleOpenNotificationAccess,
          })}

          {renderPermissionRow({
            icon: 'shield-outline',
            iconColor: colors.accent.secondary,
            title: 'Notifications & Exact Alarm',
            desc: 'Pengingat tagihan langganan H-3 dan H-0',
            granted: alarmGranted,
            onPress: handleRequestNotificationsAndAlarm,
          })}

          {renderPermissionRow({
            icon: 'battery-charging-outline',
            iconColor: colors.status.warningText,
            title: 'Battery Optimization',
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
    gap: spacing.xl,
  },
  headerBlock: {
    gap: spacing.sm,
  },
  title: {
    ...typography.displayMetric,
  },
  subtitle: {
    ...typography.body,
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

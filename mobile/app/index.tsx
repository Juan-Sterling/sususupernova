import { Redirect } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { hydrateOnboardingCompleted } from '@/services/mmkv';
import { useNova } from '@/services/NovaContext';
import { useTheme } from '@/theme/ThemeContext';
import { typography } from '@/theme/tokens';

export default function IndexScreen() {
  const { colors } = useTheme();
  const { appMode, modeLoading, user, authLoading, isConfigured } = useNova();
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(false);

  useEffect(() => {
    hydrateOnboardingCompleted()
      .then((done) => {
        setOnboardingDone(done);
      })
      .finally(() => {
        setOnboardingChecked(true);
      });
  }, []);

  if (modeLoading || authLoading || !onboardingChecked) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg.primary }]}>
        <ActivityIndicator size="large" color={colors.accent.primary} />
        <Text style={[styles.text, { color: colors.text.secondary }]}>Memuat Nova...</Text>
      </View>
    );
  }

  if (!appMode) {
    return <Redirect href="/welcome" />;
  }

  if (appMode === 'owner' && isConfigured && !user) {
    return <Redirect href="/login" />;
  }

  if (!onboardingDone) {
    return <Redirect href="/onboarding" />;
  }

  return <Redirect href="/(tabs)/chat" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  text: {
    ...typography.body,
  },
});

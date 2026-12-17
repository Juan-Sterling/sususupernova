import 'react-native-gesture-handler';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BriefingModal } from '@/components/modals/BriefingModal';
import { CharacterStudioModal } from '@/components/modals/CharacterStudioModal';
import { EditTransactionModal } from '@/components/modals/EditTransactionModal';
import { ResearchDetailModal } from '@/components/modals/ResearchDetailModal';
import { SportsDetailModal } from '@/components/modals/SportsDetailModal';
import { QuickAddOfflineModal } from '@/components/offline/QuickAddOfflineModal';
import { NovaProvider, useNova } from '@/services/NovaContext';
import { ThemeProvider, useTheme } from '@/theme/ThemeContext';
import { useRouter } from 'expo-router';

function RootNavigator() {
  const { isDark, colors } = useTheme();
  const router = useRouter();
  const {
    quickAddVisible,
    setQuickAddVisible,
    studioVisible,
    setStudioVisible,
    briefingVisible,
    setBriefingVisible,
    editingTransaction,
    setEditingTransaction,
    selectedResearch,
    setSelectedResearch,
    selectedSports,
    setSelectedSports,
  } = useNova();

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.bg.primary} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg.primary } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" />
      </Stack>

      <QuickAddOfflineModal
        visible={quickAddVisible}
        onClose={() => setQuickAddVisible(false)}
      />
      <CharacterStudioModal
        visible={studioVisible}
        onClose={() => setStudioVisible(false)}
      />
      <EditTransactionModal
        transaction={editingTransaction}
        onClose={() => setEditingTransaction(null)}
      />
      <BriefingModal
        visible={briefingVisible}
        onClose={() => setBriefingVisible(false)}
        onOpenChat={() => router.replace('/(tabs)/chat')}
      />
      <ResearchDetailModal
        item={selectedResearch}
        onClose={() => setSelectedResearch(null)}
      />
      <SportsDetailModal
        sports={selectedSports}
        onClose={() => setSelectedSports(null)}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <NovaProvider>
          <RootNavigator />
        </NovaProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

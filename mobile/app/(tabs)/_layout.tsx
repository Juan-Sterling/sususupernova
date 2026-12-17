import { Tabs } from 'expo-router';
import React from 'react';
import { BottomDockNav, DockRouteName } from '@/components/common/BottomDockNav';
import { useNova } from '@/services/NovaContext';
import { useTheme } from '@/theme/ThemeContext';

export default function TabsLayout() {
  const { setQuickAddVisible, setStudioVisible } = useNova();
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg.primary },
      }}
      tabBar={({ state, navigation }) => {
        const currentName = (state.routes[state.index]?.name ?? 'chat') as DockRouteName;
        return (
          <BottomDockNav
            activeRoute={currentName}
            onNavigate={(route) => navigation.navigate(route)}
            onQuickAdd={() => setQuickAddVisible(true)}
            onOpenStudio={() => setStudioVisible(true)}
          />
        );
      }}
    >
      <Tabs.Screen name="chat" options={{ title: 'Chat' }} />
      <Tabs.Screen name="dashboard" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="vault" options={{ title: 'Vault' }} />
    </Tabs>
  );
}

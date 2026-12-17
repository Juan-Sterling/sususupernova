import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeContext';

export type DockRouteName = 'chat' | 'dashboard' | 'vault';

interface BottomDockNavProps {
  activeRoute: DockRouteName;
  onNavigate: (route: DockRouteName) => void;
  onQuickAdd: () => void;
  onOpenStudio: () => void;
}

export function BottomDockNav({
  activeRoute,
  onNavigate,
  onQuickAdd,
  onOpenStudio,
}: BottomDockNavProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const renderTabButton = (
    route: DockRouteName,
    iconActive: keyof typeof Ionicons.glyphMap,
    iconInactive: keyof typeof Ionicons.glyphMap,
    label: string
  ) => {
    const isActive = activeRoute === route;
    return (
      <Pressable
        key={route}
        onPress={() => onNavigate(route)}
        accessibilityRole="tab"
        accessibilityState={{ selected: isActive }}
        accessibilityLabel={label}
        style={({ pressed }) => [styles.tabBtn, pressed && { opacity: 0.7 }]}
      >
        <Ionicons
          name={isActive ? iconActive : iconInactive}
          size={22}
          color={isActive ? colors.text.primary : colors.text.secondary}
        />
        <View
          style={[
            styles.activeDot,
            { backgroundColor: isActive ? colors.accent.primary : 'transparent' },
          ]}
        />
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.bg.surface,
          borderTopColor: colors.border.subtle,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {renderTabButton('chat', 'chatbubble-ellipses', 'chatbubble-ellipses-outline', 'Tab Agent Chat')}
      {renderTabButton('dashboard', 'grid', 'grid-outline', 'Tab Dashboard')}

      <Pressable
        onPress={onQuickAdd}
        accessibilityRole="button"
        accessibilityLabel="Catat Cepat atau Offline"
        style={({ pressed }) => [
          styles.centerFab,
          { backgroundColor: colors.accent.primary },
          pressed && { transform: [{ scale: 0.94 }] },
        ]}
      >
        <Ionicons name="add" size={26} color={colors.text.onAccent} />
      </Pressable>

      {renderTabButton('vault', 'albums', 'albums-outline', 'Tab Memory dan Vault')}

      <Pressable
        onPress={onOpenStudio}
        accessibilityRole="button"
        accessibilityLabel="Buka Character Studio"
        style={({ pressed }) => [styles.tabBtn, pressed && { opacity: 0.7 }]}
      >
        <Ionicons name="person-outline" size={22} color={colors.text.secondary} />
        <View style={styles.activeDot} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    minHeight: 64,
  },
  tabBtn: {
    minWidth: 48,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  activeDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  centerFab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

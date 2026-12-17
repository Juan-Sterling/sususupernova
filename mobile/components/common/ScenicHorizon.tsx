import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeContext';

interface ScenicHorizonProps {
  height?: number;
  children?: React.ReactNode;
}

/**
 * Layered scenic header backdrop inspired by Figcraft Illustration/ScenicHorizon.
 */
export function ScenicHorizon({ height = 148, children }: ScenicHorizonProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.wrapper, { height, backgroundColor: colors.hero.sky }]}>
      <Svg
        width="100%"
        height={height}
        viewBox="0 0 392 148"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
      >
        <Rect x="0" y="0" width="392" height="148" fill={colors.hero.sky} />
        {/* Celestial orb */}
        <Circle cx="308" cy="36" r="22" fill={colors.hero.orb} opacity={0.92} />
        <Circle cx="335" cy="48" r="6" fill={colors.hero.orb} opacity={0.45} />
        {/* Back hill layer */}
        <Path
          d="M0 96 C68 62, 146 72, 214 92 C282 112, 338 78, 392 86 L392 148 L0 148 Z"
          fill={colors.hero.hillBack}
        />
        {/* Mid hill layer */}
        <Path
          d="M0 116 C86 86, 178 130, 268 104 C322 88, 362 98, 392 110 L392 148 L0 148 Z"
          fill={colors.hero.hillMid}
        />
        {/* Foreground dark navy horizon */}
        <Path
          d="M0 132 C110 116, 224 142, 392 122 L392 148 L0 148 Z"
          fill={colors.hero.navy}
        />
        {/* Minimal pine silhouettes */}
        <Path d="M44 108 L50 86 L56 108 Z" fill={colors.hero.navy} opacity={0.75} />
        <Path d="M342 104 L347 84 L352 104 Z" fill={colors.hero.navy} opacity={0.75} />
      </Svg>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  content: {
    flex: 1,
    zIndex: 1,
  },
});

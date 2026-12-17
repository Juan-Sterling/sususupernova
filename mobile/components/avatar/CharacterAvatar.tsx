import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeContext';
import { AvatarMood } from '@/types/nova';

interface CharacterAvatarProps {
  mood?: AvatarMood;
  size?: number;
  avatarUri?: string;
}

export function CharacterAvatar({
  mood = 'cheerful',
  size = 40,
  avatarUri,
}: CharacterAvatarProps) {
  const { colors } = useTheme();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (mood === 'thinking') {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.09, { duration: 650, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 650, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
    } else {
      pulse.value = withTiming(1, { duration: 200 });
    }
  }, [mood, pulse]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const ringColor =
    mood === 'thinking'
      ? colors.accent.highlight
      : mood === 'warning'
        ? colors.status.warningText
        : mood === 'hype'
          ? colors.accent.primary
          : mood === 'sleepy'
            ? colors.border.control
            : colors.accent.secondary;

  const dotColor =
    mood === 'sleepy'
      ? colors.border.control
      : mood === 'warning'
        ? colors.status.warningText
        : mood === 'hype'
          ? colors.accent.primary
          : colors.accent.secondary;

  const innerSize = size - 4;

  return (
    <View
      style={[styles.container, { width: size, height: size }]}
      accessible
      accessibilityLabel={`Avatar karakter Nova dalam kondisi ${mood}`}
    >
      <Animated.View
        style={[
          styles.ring,
          ringStyle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: ringColor,
            backgroundColor: colors.hero.sky,
          },
        ]}
      >
        {avatarUri ? (
          <Image
            source={{ uri: avatarUri }}
            style={{
              width: innerSize,
              height: innerSize,
              borderRadius: innerSize / 2,
            }}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <Svg width={innerSize} height={innerSize} viewBox="0 0 40 40">
            {/* Soft aura circle */}
            <Circle cx="20" cy="20" r="20" fill={colors.hero.hillBack} />
            {/* Back hair silhouette */}
            <Path
              d="M9 19 C9 10, 31 10, 31 19 L32 32 C28 34, 12 34, 8 32 Z"
              fill={colors.hero.navy}
            />
            {/* Shoulders / outfit */}
            <Path
              d="M8 38 C9 30, 31 30, 32 38 Z"
              fill={colors.accent.primary}
            />
            <Path d="M16 31 L20 35 L24 31 Z" fill={colors.text.onAccent} opacity={0.85} />
            {/* Face */}
            <Circle cx="20" cy="19.5" r="8.2" fill="#FDE6D8" />
            {/* Bangs */}
            <Path
              d="M11.5 18 C12 11.5, 28 11.5, 28.5 18 C26 14.5, 22.5 14, 20 16 C17.5 14, 14 14.5, 11.5 18 Z"
              fill={colors.hero.navy}
            />
            {/* Hair ribbon / pin accent */}
            <Circle cx="26.5" cy="13.5" r="2.2" fill={colors.accent.primary} />
            {/* Eyes per mood */}
            {mood === 'sleepy' ? (
              <>
                <Path
                  d="M15 19.5 Q16.8 21 18.5 19.5"
                  stroke="#1E293B"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  fill="none"
                />
                <Path
                  d="M21.5 19.5 Q23.2 21 25 19.5"
                  stroke="#1E293B"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  fill="none"
                />
              </>
            ) : mood === 'hype' ? (
              <>
                <Path
                  d="M15 20 Q16.8 17.5 18.5 20"
                  stroke="#1E293B"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  fill="none"
                />
                <Path
                  d="M21.5 20 Q23.2 17.5 25 20"
                  stroke="#1E293B"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  fill="none"
                />
              </>
            ) : (
              <>
                <Circle cx="16.8" cy="19.5" r="1.3" fill="#1E293B" />
                <Circle cx="23.2" cy="19.5" r="1.3" fill="#1E293B" />
              </>
            )}
            {/* Cheek blush */}
            <Circle cx="14.5" cy="21.5" r="1.3" fill={colors.accent.primary} opacity={0.35} />
            <Circle cx="25.5" cy="21.5" r="1.3" fill={colors.accent.primary} opacity={0.35} />
            {/* Mouth per mood */}
            {mood === 'warning' ? (
              <Path
                d="M18.2 24.2 Q20 22.8 21.8 24.2"
                stroke="#9F1239"
                strokeWidth="1.4"
                strokeLinecap="round"
                fill="none"
              />
            ) : mood === 'thinking' ? (
              <Circle cx="20.5" cy="23.8" r="1.1" fill="#9F1239" />
            ) : mood === 'sleepy' ? (
              <Path
                d="M18.8 23.6 L21.2 23.6"
                stroke="#64748B"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
            ) : (
              <Path
                d="M17.5 23 Q20 25.5 22.5 23"
                stroke="#9F1239"
                strokeWidth="1.5"
                strokeLinecap="round"
                fill="none"
              />
            )}
          </Svg>
        )}
      </Animated.View>

      {mood === 'sleepy' ? (
        <View
          style={[
            styles.sleepBadge,
            { backgroundColor: colors.bg.elevated, borderColor: colors.border.subtle },
          ]}
        >
          <Text style={[styles.sleepText, { color: colors.text.secondary }]}>Zzz</Text>
        </View>
      ) : (
        <View
          style={[
            styles.statusDot,
            { backgroundColor: dotColor, borderColor: colors.bg.primary },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  statusDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  sleepBadge: {
    position: 'absolute',
    right: -6,
    top: -4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
  },
  sleepText: {
    fontSize: 9,
    fontWeight: '700',
  },
});

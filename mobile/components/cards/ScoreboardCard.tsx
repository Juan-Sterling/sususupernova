import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';
import { SportsMatch } from '@/types/nova';

interface ScoreboardCardProps {
  league: string;
  match: SportsMatch;
  onPress?: () => void;
}

export function ScoreboardCard({ league, match, onPress }: ScoreboardCardProps) {
  const { colors } = useTheme();
  const isLive = match.status === 'LIVE';
  const badgeBg = isLive ? colors.accent.primaryBg : colors.status.successBg;
  const badgeText = isLive ? colors.accent.primaryText : colors.accent.highlight;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'summary'}
      accessibilityLabel={`${league}: ${match.awayAbbr} ${match.awayScore} melawan ${match.homeAbbr} ${match.homeScore}, status ${match.status}`}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.hero.navy },
        pressed && onPress && { opacity: 0.9 },
      ]}
    >
      <View style={styles.topRow}>
        <Text style={styles.leagueText} numberOfLines={1}>
          {league} • {match.statusDetail}
        </Text>
        <View style={[styles.badge, { backgroundColor: badgeBg }]}>
          <Text style={[styles.badgeText, { color: badgeText }]}>
            {match.status}
          </Text>
        </View>
      </View>

      <View style={styles.scoreRow}>
        <View style={styles.teamBadge}>
          <Text style={styles.teamAbbr}>{match.awayAbbr}</Text>
        </View>

        <Text style={styles.scoreText}>
          {match.awayScore} - {match.homeScore}
        </Text>

        <View style={styles.teamBadge}>
          <Text style={styles.teamAbbr}>{match.homeAbbr}</Text>
        </View>
      </View>

      {match.summaryStats ? (
        <Text style={styles.statsText} numberOfLines={1}>
          {match.summaryStats}
        </Text>
      ) : (
        <Text style={styles.statsText} numberOfLines={1}>
          {match.awayTeam} vs {match.homeTeam}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  leagueText: {
    color: '#94A8AB',
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  badge: {
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  teamBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#243438',
    alignItems: 'center',
    justifyContent: 'center',
  },
  teamAbbr: {
    color: '#F4F7F8',
    fontSize: 13,
    fontWeight: '700',
  },
  scoreText: {
    color: '#F4F7F8',
    ...typography.displayMetric,
    fontVariant: ['tabular-nums'],
  },
  statsText: {
    color: '#94A8AB',
    fontSize: 12,
    textAlign: 'center',
  },
});

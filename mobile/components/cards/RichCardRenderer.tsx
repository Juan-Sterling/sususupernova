import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FinanceCard } from './FinanceCard';
import { ResearchCard } from './ResearchCard';
import { ScheduleCard } from './ScheduleCard';
import { ScoreboardCard } from './ScoreboardCard';
import { SubscriptionCard } from './SubscriptionCard';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';
import {
  KnowledgeVaultItem,
  SportsUpdatePayload,
  Subscription,
  TaskSchedule,
  ToolCardPayload,
  Transaction,
} from '@/types/nova';

interface RichCardRendererProps {
  card: ToolCardPayload;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (tx: Transaction) => void;
  onToggleSubscription: (sub: Subscription, nextActive: boolean) => void;
  onRemindSubscription: (sub: Subscription) => void;
  onToggleTask: (task: TaskSchedule) => void;
  onOpenResearch: (item: KnowledgeVaultItem) => void;
  onOpenSports: (payload: SportsUpdatePayload) => void;
}

export function RichCardRenderer({
  card,
  onEditTransaction,
  onDeleteTransaction,
  onToggleSubscription,
  onRemindSubscription,
  onToggleTask,
  onOpenResearch,
  onOpenSports,
}: RichCardRendererProps) {
  const { colors } = useTheme();

  if (card.cardType === 'finance' && card.transaction) {
    return (
      <FinanceCard
        transaction={card.transaction}
        onEdit={onEditTransaction}
        onDelete={onDeleteTransaction}
      />
    );
  }

  if (card.cardType === 'subscription') {
    const items = card.subscription
      ? [card.subscription]
      : card.subscriptions?.slice(0, 3) ?? [];

    if (items.length === 0) return null;
    return (
      <View style={styles.stack}>
        {items.map((sub) => (
          <SubscriptionCard
            key={sub.id}
            subscription={sub}
            onToggleActive={onToggleSubscription}
            onRemindH3={onRemindSubscription}
          />
        ))}
      </View>
    );
  }

  if (card.cardType === 'schedule') {
    const items = card.task ? [card.task] : card.tasks?.slice(0, 4) ?? [];
    if (items.length === 0) return null;
    return (
      <View style={styles.stack}>
        {items.map((task) => (
          <ScheduleCard key={task.id} task={task} onToggle={onToggleTask} />
        ))}
        {card.conflicts && card.conflicts.length > 0 && (
          <View style={[styles.notice, { backgroundColor: colors.status.warningBg }]}>
            <Text style={[styles.noticeText, { color: colors.status.warningText }]}>
              Bentrok jadwal terdeteksi dengan: {card.conflicts.map((c) => c.title).join(', ')}
            </Text>
          </View>
        )}
      </View>
    );
  }

  if (card.cardType === 'research') {
    const items = card.item ? [card.item] : card.items?.slice(0, 3) ?? [];
    if (items.length === 0) return null;
    return (
      <View style={styles.stack}>
        {items.map((item) => (
          <ResearchCard key={item.id} item={item} onPress={onOpenResearch} />
        ))}
      </View>
    );
  }

  if (card.cardType === 'scoreboard') {
    if (card.matches.length > 0) {
      return (
        <ScoreboardCard
          league={card.league}
          match={card.matches[0]}
          onPress={() =>
            onOpenSports({
              available: true,
              sport: card.sport,
              league: card.league,
              query_type: card.query_type,
              query: card.league,
              matches: card.matches,
              standings: card.standings,
              fetchedAt: card.fetchedAt,
              message: card.message,
            })
          }
        />
      );
    }

    if (card.standings && card.standings.length > 0) {
      return (
        <View
          style={[
            styles.notice,
            { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle, borderWidth: 1 },
          ]}
        >
          <Text style={[styles.noticeTitle, { color: colors.text.primary }]}>
            Klasemen {card.league}
          </Text>
          {card.standings.slice(0, 5).map((row) => (
            <Text key={row.abbr + row.rank} style={[styles.noticeText, { color: colors.text.secondary }]}>
              {row.rank}. {row.team} ({row.record})
            </Text>
          ))}
        </View>
      );
    }
    return null;
  }

  if (card.cardType === 'memory') {
    return (
      <View style={[styles.notice, { backgroundColor: colors.status.successBg }]}>
        <Text style={[styles.noticeText, { color: colors.status.successText }]}>
          Memori diperbarui: {card.key}
        </Text>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.sm,
  },
  notice: {
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  noticeTitle: {
    ...typography.heading2,
  },
  noticeText: {
    ...typography.caption,
  },
});

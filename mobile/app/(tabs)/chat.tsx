import { Ionicons } from '@expo/vector-icons';
import { FlashList } from '@shopify/flash-list';
import * as ImagePicker from 'expo-image-picker';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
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
import { RichCardRenderer } from '@/components/cards/RichCardRenderer';
import { OfflineBanner } from '@/components/offline/OfflineBanner';
import {
  ApiRateLimitError,
  compressReceiptImage,
  sendChatToBackend,
  sendGuestActionToBackend,
} from '@/services/api';
import {
  applyGuestToolCards,
  repoDeleteTransaction,
  repoToggleSubscription,
  repoToggleTask,
} from '@/services/repository';
import { scheduleSubscriptionReminders } from '@/services/notification';
import { useNova } from '@/services/NovaContext';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';
import { ChatMessage, ToolCardPayload } from '@/types/nova';

function getToneShortLabel(tone: string): string {
  if (tone === 'cool_swag') return 'Swag';
  if (tone === 'casual_bestie') return 'Bestie';
  return 'Chic';
}

export default function ChatScreen() {
  const { colors, isDark, toggleTheme } = useTheme();
  const {
    appMode,
    guestQuota,
    refreshGuestQuota,
    isConnected,
    isThinking,
    setIsThinking,
    avatarMood,
    preferences,
    monthlySpent,
    pendingTransactions,
    tasks,
    vaultItems,
    setQuickAddVisible,
    setBriefingVisible,
    setEditingTransaction,
    setSelectedResearch,
    setSelectedSports,
    subscriptions,
  } = useNova();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [pendingImage, setPendingImage] = useState<{ uri: string; base64: string } | null>(null);
  const [rateLimitError, setRateLimitError] = useState<string | null>(null);
  const listRef = useRef<FlashList<ChatMessage>>(null);

  const toneShort = getToneShortLabel(preferences.persona_tone);

  const handlePickReceipt = async () => {
    if (!isConnected) return;

    const pickFromGallery = async () => {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.9,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        const compressed = await compressReceiptImage(res.assets[0].uri);
        setPendingImage(compressed);
      }
    };

    const launchCamera = async () => {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== 'granted') {
        await pickFromGallery();
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.9,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        const compressed = await compressReceiptImage(res.assets[0].uri);
        setPendingImage(compressed);
      }
    };

    if (Platform.OS === 'web') {
      await pickFromGallery();
      return;
    }

    Alert.alert('Unggah Struk Belanja', 'Pilih sumber gambar struk (dikompresi 1024px):', [
      { text: 'Kamera', onPress: () => void launchCamera() },
      { text: 'Galeri', onPress: () => void pickFromGallery() },
      { text: 'Batal', style: 'cancel' },
    ]);
  };

  const handleSendMessage = async (overrideText?: string) => {
    if (!isConnected || isThinking) return;
    const text = (overrideText ?? inputText).trim();
    if (!text && !pendingImage) return;

    setRateLimitError(null);
    const nowTime = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: text || 'Tolong baca struk ini dan catat transaksinya.',
      timestamp: nowTime,
      imageUri: pendingImage?.uri,
    };

    const assistantId = `assistant-${Date.now() + 1}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      timestamp: nowTime,
      cards: [],
    };

    const historyForApi = [...messages, userMsg];
    const imageToSend = pendingImage?.base64;

    setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
    if (!overrideText) setInputText('');
    setPendingImage(null);
    setIsThinking(true);

    try {
      if (appMode === 'guest') {
        const guestResponse = await sendGuestActionToBackend({
          messages: historyForApi,
          imageBase64: imageToSend,
          preferences,
          monthlySpent,
          pendingTransactionsCount: pendingTransactions.length,
          subscriptions,
          tasks,
          vaultItems,
        });

        await applyGuestToolCards(guestResponse.cards);
        refreshGuestQuota();

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text:
                    guestResponse.text ||
                    (guestResponse.cards.length > 0 ? 'Sudah dicatat di perangkat!' : m.text),
                  cards: guestResponse.cards,
                }
              : m
          )
        );
      } else {
        const response = await sendChatToBackend({
          messages: historyForApi,
          imageBase64: imageToSend,
          personaTone: preferences.persona_tone,
          agentName: preferences.agent_name,
          onTextDelta: (accText) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, text: accText } : m))
            );
          },
          onCard: (card: ToolCardPayload) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, cards: [...(m.cards ?? []), card] }
                  : m
              )
            );
          },
        });

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: response.text || (response.cards.length > 0 ? 'Sudah diproses!' : m.text),
                  cards: response.cards.length > 0 ? response.cards : m.cards,
                }
              : m
          )
        );
      }
    } catch (err) {
      if (err instanceof ApiRateLimitError) {
        setRateLimitError(err.message);
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
      } else {
        const rawMsg = err instanceof Error ? err.message : '';
        const msg =
          !rawMsg || /gemini|models\//i.test(rawMsg)
            ? 'Gagal terhubung ke layanan AI. Silakan coba lagi.'
            : rawMsg;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: msg, isError: true } : m
          )
        );
      }
    } finally {
      setIsThinking(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg.primary }]} edges={['top']}>
      {/* Sticky Companion Header Stage */}
      <View
        style={[
          styles.header,
          { backgroundColor: colors.hero.sky },
        ]}
      >
        <View style={styles.headerLeft}>
          <CharacterAvatar
            size={40}
            mood={avatarMood}
            avatarUri={preferences.avatar_uri}
          />
          <View style={styles.headerTitleWrap}>
            <Text style={[styles.headerTitle, { color: colors.text.primary }]} numberOfLines={1}>
              {preferences.agent_name} • {toneShort}
            </Text>
            <Text
              style={[
                styles.headerSub,
                { color: isConnected ? colors.accent.secondary : colors.status.dangerText },
              ]}
              numberOfLines={1}
            >
              {isConnected
                ? appMode === 'guest'
                  ? 'Online • Mode Lokal (SQLite)'
                  : 'Online • Siap bantu catat hari ini'
                : 'Offline • Fitur AI dikunci sementara'}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <View
            style={[
              styles.modePill,
              {
                backgroundColor:
                  appMode === 'guest' ? colors.status.successBg : colors.bg.surface,
              },
            ]}
          >
            <Text style={[styles.modePillText, { color: colors.status.successText }]}>
              {appMode === 'guest' ? `Local • ${guestQuota.used}/${guestQuota.limit}` : 'Cloud'}
            </Text>
          </View>

          <Pressable
            onPress={() => setBriefingVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Buka Morning Briefing"
            style={({ pressed }) => [
              styles.iconBtn,
              { backgroundColor: colors.bg.surface },
              pressed && { opacity: 0.75 },
            ]}
          >
            <Ionicons name="calendar-outline" size={18} color={colors.accent.secondary} />
          </Pressable>

          <Pressable
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel={isDark ? 'Ganti ke Warm Light Mode' : 'Ganti ke Dark OLED Mode'}
            style={({ pressed }) => [
              styles.iconBtn,
              { backgroundColor: colors.bg.surface },
              pressed && { opacity: 0.75 },
            ]}
          >
            <Ionicons
              name={isDark ? 'sunny-outline' : 'moon-outline'}
              size={18}
              color={colors.text.primary}
            />
          </Pressable>
        </View>
      </View>

      <OfflineBanner visible={!isConnected} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View style={{ flex: 1 }}>
          <FlashList
            ref={listRef}
            data={messages}
            estimatedItemSize={150}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <View
                  style={[
                    styles.stateCard,
                    { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
                  ]}
                >
                  <View style={styles.stateRow}>
                    <CharacterAvatar
                      size={44}
                      mood={avatarMood}
                      avatarUri={preferences.avatar_uri}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.stateTitle, { color: colors.text.primary }]}>
                        Halo, {preferences.user_greeting || 'Kak'}
                      </Text>
                      <Text style={[styles.stateDesc, { color: colors.text.secondary }]}>
                        Kirim catatan pengeluaran, foto struk, jadwal, tautan riset, atau cek skor tim favorit.
                      </Text>
                    </View>
                  </View>

                  <View style={styles.emptyActions}>
                    <Pressable
                      onPress={() => setQuickAddVisible(true)}
                      accessibilityRole="button"
                      accessibilityLabel="Catat Transaksi Pertama"
                      style={[
                        styles.stateBtn,
                        { backgroundColor: colors.accent.secondaryBtn },
                      ]}
                    >
                      <Text style={[styles.stateBtnText, { color: colors.text.onAccent }]}>
                        Catat Transaksi Pertama
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            }
            ListFooterComponent={
              <View style={styles.footerStates}>
                {isThinking && (
                  <View
                    style={[
                      styles.stateCard,
                      { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
                    ]}
                  >
                    <View style={styles.stateRow}>
                      <ActivityIndicator size="small" color={colors.accent.highlight} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.stateTitle, { color: colors.text.primary }]}>
                          {preferences.agent_name} sedang memproses...
                        </Text>
                        <Text style={[styles.stateDesc, { color: colors.text.secondary }]}>
                          Menjalankan penalaran dan alat bantu asisten
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                {rateLimitError && (
                  <View
                    style={[
                      styles.stateCard,
                      { backgroundColor: colors.bg.surface, borderColor: colors.status.warningText },
                    ]}
                  >
                    <Text style={[styles.stateTitle, { color: colors.status.warningText }]}>
                      Kuota AI harian penuh (Error 429)
                    </Text>
                    <Text style={[styles.stateDesc, { color: colors.text.secondary }]}>
                      {rateLimitError}
                    </Text>
                    <Pressable
                      onPress={() => setQuickAddVisible(true)}
                      accessibilityRole="button"
                      accessibilityLabel="Buka Catat Offline"
                      style={[styles.stateBtn, { backgroundColor: colors.accent.primary }]}
                    >
                      <Text style={[styles.stateBtnText, { color: colors.text.onAccent }]}>
                        Buka Catat Offline
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>
            }
            renderItem={({ item }) => {
              if (item.role === 'user') {
                return (
                  <View style={styles.userRow}>
                    <View
                      style={[
                        styles.userBubble,
                        { backgroundColor: colors.accent.primary },
                      ]}
                    >
                      {item.imageUri && (
                        <Image
                          source={{ uri: item.imageUri }}
                          style={styles.receiptPreview}
                          accessibilityLabel="Foto struk yang dikirim"
                        />
                      )}
                      <Text style={[styles.userText, { color: colors.text.onAccent }]}>
                        {item.text}
                      </Text>
                    </View>
                  </View>
                );
              }

              return (
                <View style={styles.aiWrap}>
                  {Boolean(item.text) && (
                    <Text
                      style={[
                        styles.aiText,
                        { color: item.isError ? colors.status.dangerText : colors.text.primary },
                      ]}
                    >
                      {item.text} ({item.timestamp})
                    </Text>
                  )}

                  {item.cards?.map((card, idx) => (
                    <RichCardRenderer
                      key={`${item.id}-card-${idx}`}
                      card={card}
                      onEditTransaction={(tx) => setEditingTransaction(tx)}
                      onDeleteTransaction={(tx) => {
                        repoDeleteTransaction(tx.id, appMode).catch(() => {});
                      }}
                      onToggleSubscription={(sub, nextActive) => {
                        repoToggleSubscription(sub.id, nextActive, appMode).catch(() => {});
                      }}
                      onRemindSubscription={() => {
                        scheduleSubscriptionReminders(subscriptions).catch(() => {});
                      }}
                      onToggleTask={(task) => {
                        repoToggleTask(task.id, !task.is_completed, appMode).catch(() => {});
                      }}
                      onOpenResearch={(research) => setSelectedResearch(research)}
                      onOpenSports={(sports) => setSelectedSports(sports)}
                    />
                  ))}
                </View>
              );
            }}
          />
        </View>

        {/* Quick Action Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
          style={styles.chipsScroll}
        >
          <Pressable
            onPress={() => setQuickAddVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Tambah pengeluaran cepat"
            style={[
              styles.chip,
              { backgroundColor: colors.bg.elevated, borderColor: colors.border.subtle },
            ]}
          >
            <Text style={[styles.chipText, { color: colors.text.primary }]}>+ Log Expense</Text>
          </Pressable>

          <Pressable
            onPress={() => setBriefingVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Buka Briefing harian"
            style={[
              styles.chip,
              { backgroundColor: colors.bg.elevated, borderColor: colors.border.subtle },
            ]}
          >
            <Text style={[styles.chipText, { color: colors.text.primary }]}>Briefing</Text>
          </Pressable>

          <Pressable
            onPress={() => void handleSendMessage('Cek skor NBA tim favoritku hari ini')}
            disabled={!isConnected || isThinking}
            accessibilityRole="button"
            accessibilityLabel="Cek skor NBA terbaru"
            style={[
              styles.chip,
              {
                backgroundColor: colors.bg.elevated,
                borderColor: colors.border.subtle,
                opacity: isConnected ? 1 : 0.45,
              },
            ]}
          >
            <Text style={[styles.chipText, { color: colors.text.primary }]}>NBA Scores</Text>
          </Pressable>
        </ScrollView>

        {/* Pending receipt preview */}
        {pendingImage && (
          <View
            style={[
              styles.attachmentBar,
              { backgroundColor: colors.bg.surface, borderTopColor: colors.border.subtle },
            ]}
          >
            <Image source={{ uri: pendingImage.uri }} style={styles.attachmentThumb} />
            <Text style={[styles.attachmentText, { color: colors.text.secondary }]}>
              Struk siap dikirim (JPEG 1024px)
            </Text>
            <Pressable
              onPress={() => setPendingImage(null)}
              accessibilityRole="button"
              accessibilityLabel="Hapus lampiran struk"
              style={styles.removeAttachBtn}
            >
              <Ionicons name="close-circle" size={20} color={colors.status.dangerText} />
            </Pressable>
          </View>
        )}

        {/* Multimodal Input Bar */}
        <View
          style={[
            styles.inputBar,
            { backgroundColor: colors.bg.elevated, borderColor: colors.border.subtle },
          ]}
        >
          <Pressable
            onPress={() => void handlePickReceipt()}
            disabled={!isConnected}
            accessibilityRole="button"
            accessibilityLabel="Ambil foto atau pilih gambar struk"
            style={[styles.inputIconBtn, { opacity: isConnected ? 1 : 0.4 }]}
          >
            <Ionicons name="camera-outline" size={22} color={colors.text.secondary} />
          </Pressable>

          <TextInput
            value={inputText}
            onChangeText={setInputText}
            editable={isConnected}
            placeholder={
              isConnected ? `Ngobrol sama ${preferences.agent_name}...` : 'Koneksi terputus...'
            }
            placeholderTextColor={colors.text.secondary}
            onSubmitEditing={() => void handleSendMessage()}
            returnKeyType="send"
            style={[styles.textInput, { color: colors.text.primary }]}
          />

          <Pressable
            onPress={() => void handleSendMessage()}
            disabled={!isConnected || isThinking}
            accessibilityRole="button"
            accessibilityLabel="Kirim pesan"
            style={({ pressed }) => [
              styles.sendBtn,
              {
                backgroundColor: colors.accent.primary,
                opacity: isConnected && !isThinking ? 1 : 0.4,
              },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Ionicons name="send" size={17} color={colors.text.onAccent} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: spacing.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  headerTitleWrap: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    ...typography.heading1,
    fontSize: 16,
  },
  headerSub: {
    ...typography.caption,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  modePill: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  modePillText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  emptyWrap: {
    paddingTop: spacing.xl,
  },
  footerStates: {
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  stateCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  stateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  stateTitle: {
    ...typography.heading2,
  },
  stateDesc: {
    ...typography.caption,
    lineHeight: 18,
  },
  emptyActions: {
    flexDirection: 'row',
  },
  stateBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  stateBtnText: {
    ...typography.caption,
    fontWeight: '700',
  },
  userRow: {
    alignItems: 'flex-end',
    marginBottom: spacing.sm,
  },
  userBubble: {
    maxWidth: '82%',
    borderRadius: radii.lg,
    borderBottomRightRadius: 4,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  receiptPreview: {
    width: 180,
    height: 120,
    borderRadius: radii.sm,
  },
  userText: {
    ...typography.body,
    fontWeight: '500',
  },
  aiWrap: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  aiText: {
    ...typography.body,
  },
  chipsScroll: {
    maxHeight: 52,
  },
  chipsRow: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    gap: spacing.sm,
    alignItems: 'center',
  },
  chip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  chipText: {
    ...typography.caption,
    fontWeight: '600',
  },
  attachmentBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    gap: spacing.sm,
  },
  attachmentThumb: {
    width: 36,
    height: 36,
    borderRadius: 6,
  },
  attachmentText: {
    ...typography.caption,
    flex: 1,
  },
  removeAttachBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    marginTop: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingLeft: spacing.xs,
    paddingRight: spacing.xs,
    minHeight: 52,
    gap: spacing.xs,
  },
  inputIconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    ...typography.body,
    paddingVertical: spacing.sm,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

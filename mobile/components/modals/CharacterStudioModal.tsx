import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CharacterAvatar } from '@/components/avatar/CharacterAvatar';
import { useNova } from '@/services/NovaContext';
import { repoSavePreferences } from '@/services/repository';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';
import { PersonaTone } from '@/types/nova';

interface CharacterStudioModalProps {
  visible: boolean;
  onClose: () => void;
}

export function CharacterStudioModal({ visible, onClose }: CharacterStudioModalProps) {
  const { colors } = useTheme();
  const { appMode, preferences } = useNova();

  const [agentName, setAgentName] = useState(preferences.agent_name);
  const [userGreeting, setUserGreeting] = useState(preferences.user_greeting);
  const [personaTone, setPersonaTone] = useState<PersonaTone>(preferences.persona_tone);
  const [avatarUri, setAvatarUri] = useState(preferences.avatar_uri);
  const [voiceEnabled, setVoiceEnabled] = useState(preferences.voice_enabled);
  const [budgetText, setBudgetText] = useState(String(preferences.monthly_budget_limit));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setAgentName(preferences.agent_name);
      setUserGreeting(preferences.user_greeting);
      setPersonaTone(preferences.persona_tone);
      setAvatarUri(preferences.avatar_uri);
      setVoiceEnabled(preferences.voice_enabled);
      setBudgetText(String(preferences.monthly_budget_limit));
      setError(null);
    }
  }, [visible, preferences]);

  const handlePickAvatar = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setAvatarUri(res.assets[0].uri);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const budgetLimit = Number(budgetText.replace(/[^\d]/g, '')) || 3000000;
      await repoSavePreferences(
        {
          agent_name: agentName.trim() || 'Nova',
          user_greeting: userGreeting.trim() || 'Kak',
          persona_tone: personaTone,
          avatar_uri: avatarUri,
          voice_enabled: voiceEnabled,
          monthly_budget_limit: budgetLimit,
        },
        appMode
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan karakter.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: colors.bg.primary }]}>
        <View style={[styles.header, { borderBottomColor: colors.border.subtle }]}>
          <Text style={[styles.headerTitle, { color: colors.text.primary }]}>Character Studio</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Tutup Character Studio"
            style={[styles.closeBtn, { backgroundColor: colors.bg.elevated }]}
          >
            <Text style={[styles.closeLabel, { color: colors.text.primary }]}>Tutup</Text>
          </Pressable>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View
              style={[
                styles.avatarCard,
                { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
              ]}
            >
              <CharacterAvatar size={64} mood="cheerful" avatarUri={avatarUri} />
              <View style={styles.avatarMeta}>
                <Text style={[styles.caption, { color: colors.text.secondary }]}>
                  Ilustrasi 2D Ringan atau Galeri Lokal
                </Text>
                <Pressable
                  onPress={handlePickAvatar}
                  accessibilityRole="button"
                  accessibilityLabel="Unggah Avatar dari Galeri"
                  style={[styles.uploadBtn, { backgroundColor: colors.accent.primaryBg }]}
                >
                  <Text style={[styles.uploadText, { color: colors.accent.primaryText }]}>
                    Unggah Avatar dari Galeri
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.caption, { color: colors.text.secondary }]}>Nama Agen AI</Text>
              <TextInput
                value={agentName}
                onChangeText={setAgentName}
                placeholder="Nova"
                placeholderTextColor={colors.text.secondary}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.bg.surface,
                    color: colors.text.primary,
                    borderColor: colors.border.subtle,
                  },
                ]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.caption, { color: colors.text.secondary }]}>
                Sapaan Pengguna
              </Text>
              <TextInput
                value={userGreeting}
                onChangeText={setUserGreeting}
                placeholder="Kak"
                placeholderTextColor={colors.text.secondary}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.bg.surface,
                    color: colors.text.primary,
                    borderColor: colors.border.subtle,
                  },
                ]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.caption, { color: colors.text.secondary }]}>
                Gaya Bicara (System Prompt Persona)
              </Text>
              <View style={[styles.segmentWrap, { backgroundColor: colors.bg.surface }]}>
                {(
                  [
                    { id: 'chic_energetic', label: 'Chic' },
                    { id: 'cool_swag', label: 'Swag' },
                    { id: 'casual_bestie', label: 'Bestie' },
                  ] as const
                ).map((tone) => {
                  const active = personaTone === tone.id;
                  return (
                    <Pressable
                      key={tone.id}
                      onPress={() => setPersonaTone(tone.id)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.segmentBtn,
                        active && { backgroundColor: colors.accent.primary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          { color: active ? colors.text.onAccent : colors.text.primary },
                        ]}
                      >
                        {tone.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.caption, { color: colors.text.secondary }]}>
                Batas Budget Bulanan (Rp)
              </Text>
              <TextInput
                value={budgetText}
                onChangeText={setBudgetText}
                keyboardType="numeric"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.bg.surface,
                    color: colors.text.primary,
                    borderColor: colors.border.subtle,
                  },
                ]}
              />
            </View>

            <View
              style={[
                styles.switchCard,
                { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.switchTitle, { color: colors.text.primary }]}>
                  Suara Morning Briefing
                </Text>
                <Text style={[styles.caption, { color: colors.text.secondary }]}>
                  Pembacaan otomatis via expo-speech
                </Text>
              </View>
              <Switch
                value={voiceEnabled}
                onValueChange={setVoiceEnabled}
                trackColor={{ false: colors.bg.elevated, true: colors.accent.secondary }}
                thumbColor={colors.text.onAccent}
              />
            </View>

            {error && (
              <Text style={[styles.errorText, { color: colors.status.dangerText }]}>{error}</Text>
            )}
          </ScrollView>
        </KeyboardAvoidingView>

        <View style={[styles.footer, { borderTopColor: colors.border.subtle }]}>
          <Pressable
            onPress={handleSave}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="Simpan Pengaturan Karakter"
            style={({ pressed }) => [
              styles.saveBtn,
              { backgroundColor: colors.accent.primary },
              (pressed || saving) && { opacity: 0.85 },
            ]}
          >
            <Text style={[styles.saveLabel, { color: colors.text.onAccent }]}>
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan Karakter'}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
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
    borderBottomWidth: 1,
  },
  headerTitle: {
    ...typography.heading1,
  },
  closeBtn: {
    minHeight: 40,
    minWidth: 64,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  closeLabel: {
    ...typography.caption,
    fontWeight: '600',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  avatarCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.lg,
  },
  avatarMeta: {
    flex: 1,
    gap: spacing.sm,
  },
  uploadBtn: {
    minHeight: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  uploadText: {
    ...typography.caption,
    fontWeight: '700',
  },
  fieldGroup: {
    gap: 6,
  },
  caption: {
    ...typography.caption,
  },
  input: {
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    ...typography.body,
  },
  segmentWrap: {
    flexDirection: 'row',
    borderRadius: radii.md,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    ...typography.caption,
    fontWeight: '700',
  },
  switchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.md,
  },
  switchTitle: {
    ...typography.heading2,
  },
  errorText: {
    ...typography.caption,
    fontWeight: '600',
  },
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
  },
  saveBtn: {
    minHeight: 50,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveLabel: {
    ...typography.heading2,
  },
});

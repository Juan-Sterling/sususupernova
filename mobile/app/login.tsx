import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import React, { useState } from 'react';
import {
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
import { ScenicHorizon } from '@/components/common/ScenicHorizon';
import {
  OWNER_UID,
  getFirebaseAuth,
  isAuthorizedOwner,
  isFirebaseConfigured,
  logoutUser,
  signInWithGoogleIdToken,
} from '@/services/firebase';
import { useNova } from '@/services/NovaContext';
import { useTheme } from '@/theme/ThemeContext';
import { radii, spacing, typography } from '@/theme/tokens';

export default function LoginScreen() {
  const { colors } = useTheme();
  const { authError, selectAppMode } = useNova();
  const router = useRouter();
  const [localError, setLocalError] = useState<string | null>(null);
  const [googleIdTokenInput, setGoogleIdTokenInput] = useState('');
  const [showTokenFallback, setShowTokenFallback] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    if (!isFirebaseConfigured()) {
      setLocalError('Konfigurasi Firebase (.env) belum diisi.');
      return;
    }

    setLoading(true);
    try {
      if (Platform.OS === 'web') {
        const auth = getFirebaseAuth();
        const provider = new GoogleAuthProvider();
        const res = await signInWithPopup(auth, provider);
        if (!isAuthorizedOwner(res.user)) {
          const detectedUid = res.user.uid;
          await logoutUser();
          setLocalError(
            OWNER_UID === 'pending_uid'
              ? `Setup awal: salin User UID Anda (${detectedUid}) ke EXPO_PUBLIC_OWNER_UID di mobile/.env dan ALLOWED_USER_UID di Vercel.`
              : 'Akses ditolak: Akun Google lain tidak memiliki akses OWNER_UID.'
          );
          return;
        }
        router.replace('/');
        return;
      }

      // On Android Development Build without native Google Sign-In module linked,
      // allow entering a Google ID token or configuring expo-auth-session.
      if (googleIdTokenInput.trim()) {
        await signInWithGoogleIdToken(googleIdTokenInput.trim());
        router.replace('/');
        return;
      }

      setShowTokenFallback(true);
      setLocalError(
        'Untuk Android Development Build, tempel Google ID Token atau aktifkan Google Sign-In native.'
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
    } finally {
      setLoading(false);
    }
  };

  const displayError = localError || authError;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg.primary }]}>
      <ScenicHorizon height={176}>
        <View style={styles.heroAvatar}>
          <CharacterAvatar size={56} mood="cheerful" />
        </View>
      </ScenicHorizon>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={styles.headerBlock}>
            <Text style={[styles.title, { color: colors.text.primary }]}>
              Nova Personal Agent
            </Text>
            <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
              Masuk dengan akun Google pemilik aplikasi untuk sinkronisasi real-time Firestore dan AI Agent.
            </Text>
          </View>

          <View
            style={[
              styles.securityCard,
              { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
            ]}
          >
            <View style={styles.securityHeader}>
              <Ionicons name="shield-checkmark-outline" size={18} color={colors.accent.secondary} />
              <Text style={[styles.securityTitle, { color: colors.text.primary }]}>
                Autentikasi Single-User (OWNER_UID)
              </Text>
            </View>
            <Text style={[styles.securityBody, { color: colors.text.secondary }]}>
              Firebase Rules dan backend Vercel hanya mengizinkan satu akun Google pemilik yang terdaftar
              {OWNER_UID ? ` (${OWNER_UID.slice(0, 8)}...)` : ''}.
            </Text>
          </View>

          {displayError && (
            <View style={[styles.errorBox, { backgroundColor: colors.status.dangerBg }]}>
              <Text style={[styles.errorText, { color: colors.status.dangerText }]}>
                {displayError}
              </Text>
            </View>
          )}

          {showTokenFallback && Platform.OS !== 'web' && (
            <TextInput
              value={googleIdTokenInput}
              onChangeText={setGoogleIdTokenInput}
              placeholder="Tempel Google ID Token (Dev Build)"
              placeholderTextColor={colors.text.secondary}
              style={[
                styles.tokenInput,
                {
                  backgroundColor: colors.bg.surface,
                  color: colors.text.primary,
                  borderColor: colors.border.subtle,
                },
              ]}
            />
          )}

          <Pressable
            onPress={handleGoogleSignIn}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Masuk dengan Google"
            style={({ pressed }) => [
              styles.ctaBtn,
              { backgroundColor: colors.accent.primary },
              (pressed || loading) && { opacity: 0.85 },
            ]}
          >
            <Text style={[styles.ctaText, { color: colors.text.onAccent }]}>
              {loading ? 'Memverifikasi...' : 'Masuk dengan Google'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              selectAppMode(null);
              router.replace('/welcome');
            }}
            accessibilityRole="button"
            accessibilityLabel="Kembali pilih mode aplikasi"
            style={({ pressed }) => [
              styles.backModeBtn,
              { borderColor: colors.border.subtle },
              pressed && { opacity: 0.75 },
            ]}
          >
            <Text style={[styles.backModeText, { color: colors.text.secondary }]}>
              Kembali ke Pilih Mode (Guest / Owner)
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  heroAvatar: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  headerBlock: {
    gap: spacing.sm,
  },
  title: {
    ...typography.displayMetric,
  },
  subtitle: {
    ...typography.body,
  },
  securityCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  securityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  securityTitle: {
    ...typography.heading2,
  },
  securityBody: {
    ...typography.caption,
    lineHeight: 18,
  },
  errorBox: {
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: {
    ...typography.caption,
    fontWeight: '600',
  },
  tokenInput: {
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    ...typography.body,
  },
  ctaBtn: {
    minHeight: 50,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  ctaText: {
    ...typography.heading2,
  },
  backModeBtn: {
    minHeight: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backModeText: {
    ...typography.caption,
    fontWeight: '600',
  },
});

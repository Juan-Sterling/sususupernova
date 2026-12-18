import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppMode, GuestQuotaState } from '@/types/nova';

const APP_MODE_KEY = 'nova_app_mode';
const ONBOARDING_KEY = 'nova_onboarding_completed';
const GUEST_DEVICE_ID_KEY = 'nova_guest_device_id';
const GUEST_QUOTA_KEY = 'nova_guest_quota';
const GUEST_DAILY_LIMIT = 30;

interface SimpleKV {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
  delete: (key: string) => void;
}

const memoryFallback = new Map<string, string>();

function createStorage(): SimpleKV {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-mmkv') as { MMKV?: new (opts: { id: string }) => SimpleKV };
    if (mod?.MMKV) {
      return new mod.MMKV({ id: 'nova-preferences-mmkv' });
    }
  } catch {
    // Fallback for Expo Web or Node unit test environment without native JSI
  }

  return {
    getString(key: string) {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key) ?? undefined;
      }
      return memoryFallback.get(key);
    },
    set(key: string, value: string) {
      memoryFallback.set(key, value);
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(key, value);
        } catch {
          // Ignore storage quota errors
        }
      } else {
        AsyncStorage.setItem(key, value).catch(() => {});
      }
    },
    delete(key: string) {
      memoryFallback.delete(key);
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // Ignore
        }
      } else {
        AsyncStorage.removeItem(key).catch(() => {});
      }
    },
  };
}

const kv = createStorage();

export function getJakartaDayKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function getStoredAppMode(): AppMode | null {
  const val = kv.getString(APP_MODE_KEY);
  if (val === 'owner' || val === 'guest') return val;
  return null;
}

export async function hydrateStoredAppMode(): Promise<AppMode | null> {
  const syncVal = getStoredAppMode();
  if (syncVal) return syncVal;
  try {
    const asyncVal = await AsyncStorage.getItem(APP_MODE_KEY);
    if (asyncVal === 'owner' || asyncVal === 'guest') {
      kv.set(APP_MODE_KEY, asyncVal);
      return asyncVal;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function setStoredAppMode(mode: AppMode | null) {
  if (!mode) {
    kv.delete(APP_MODE_KEY);
    AsyncStorage.removeItem(APP_MODE_KEY).catch(() => {});
    return;
  }
  kv.set(APP_MODE_KEY, mode);
  AsyncStorage.setItem(APP_MODE_KEY, mode).catch(() => {});
}

export function getStoredOnboardingCompleted(): boolean {
  return kv.getString(ONBOARDING_KEY) === 'true';
}

export async function hydrateOnboardingCompleted(): Promise<boolean> {
  if (getStoredOnboardingCompleted()) return true;
  try {
    const val = await AsyncStorage.getItem(ONBOARDING_KEY);
    if (val === 'true') {
      kv.set(ONBOARDING_KEY, 'true');
      return true;
    }
  } catch {
    // Ignore
  }
  return false;
}

export function setStoredOnboardingCompleted(done: boolean) {
  if (!done) {
    kv.delete(ONBOARDING_KEY);
    AsyncStorage.removeItem(ONBOARDING_KEY).catch(() => {});
    return;
  }
  kv.set(ONBOARDING_KEY, 'true');
  AsyncStorage.setItem(ONBOARDING_KEY, 'true').catch(() => {});
}

export function getOrCreateGuestDeviceId(): string {
  const existing = kv.getString(GUEST_DEVICE_ID_KEY);
  if (existing && existing.length >= 6) return existing;
  const generated = `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  kv.set(GUEST_DEVICE_ID_KEY, generated);
  return generated;
}

export function getGuestQuotaState(): GuestQuotaState {
  const today = getJakartaDayKey();
  const raw = kv.getString(GUEST_QUOTA_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as GuestQuotaState;
      if (parsed.day === today && typeof parsed.used === 'number') {
        return {
          limit: parsed.limit || GUEST_DAILY_LIMIT,
          used: parsed.used,
          remaining: Math.max(0, (parsed.limit || GUEST_DAILY_LIMIT) - parsed.used),
          day: today,
        };
      }
    } catch {
      // Reset malformed quota
    }
  }
  return {
    limit: GUEST_DAILY_LIMIT,
    used: 0,
    remaining: GUEST_DAILY_LIMIT,
    day: today,
  };
}

export function saveGuestQuotaState(next: GuestQuotaState) {
  kv.set(GUEST_QUOTA_KEY, JSON.stringify(next));
}

export function clearAllGuestMmkvData() {
  kv.delete(APP_MODE_KEY);
  kv.delete(ONBOARDING_KEY);
  kv.delete(GUEST_DEVICE_ID_KEY);
  kv.delete(GUEST_QUOTA_KEY);
  AsyncStorage.multiRemove([
    APP_MODE_KEY,
    ONBOARDING_KEY,
    GUEST_DEVICE_ID_KEY,
    GUEST_QUOTA_KEY,
  ]).catch(() => {});
}

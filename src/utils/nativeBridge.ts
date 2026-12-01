import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';

const REMOTE_GATEWAY_STORAGE_KEY = 'altgym_remote_api_base_url';
const REST_NOTIFICATION_ID = 7401;

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getRemoteGatewayBaseUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(REMOTE_GATEWAY_STORAGE_KEY)?.trim();
      if (saved) return saved.replace(/\/+$/, '');
    } catch {
      // Ignore storage failures
    }
  }
  const envBase = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_API_BASE_URL;
  return envBase ? envBase.trim().replace(/\/+$/, '') : '';
}

export function setRemoteGatewayBaseUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '');
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        window.localStorage.setItem(REMOTE_GATEWAY_STORAGE_KEY, normalized);
      } else {
        window.localStorage.removeItem(REMOTE_GATEWAY_STORAGE_KEY);
      }
    } catch {
      // Ignore storage failures
    }
  }
  return normalized;
}

/**
 * Resolves `/api/...` paths seamlessly for both Web/Express and standalone Capacitor APK.
 */
export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const remoteBase = getRemoteGatewayBaseUrl();
  if (remoteBase) {
    return `${remoteBase}${cleanPath}`;
  }
  return cleanPath;
}

export async function initNativeShell(): Promise<void> {
  if (!isCapacitorNative()) return;
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#050507' });
  } catch {
    // Ignore on platforms where StatusBar plugin is unavailable
  }
}

export async function triggerNativeHaptic(
  intensity: 'light' | 'medium' | 'heavy' | 'success' = 'medium',
): Promise<void> {
  if (isCapacitorNative()) {
    try {
      if (intensity === 'success') {
        await Haptics.notification({ type: NotificationType.Success });
      } else {
        const style =
          intensity === 'light'
            ? ImpactStyle.Light
            : intensity === 'heavy'
              ? ImpactStyle.Heavy
              : ImpactStyle.Medium;
        await Haptics.impact({ style });
      }
      return;
    } catch {
      // Fall back to navigator.vibrate below
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      const ms = intensity === 'light' ? 20 : intensity === 'heavy' ? 75 : intensity === 'success' ? [45, 40, 80] : 40;
      navigator.vibrate(ms);
    } catch {
      // Ignore on unsupported browsers
    }
  }
}

let activeWakeLock: { release: () => Promise<void> } | null = null;

export async function setScreenKeepAwake(keepAwake: boolean): Promise<void> {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as unknown as {
    wakeLock?: {
      request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
    };
  };
  if (!nav.wakeLock) return;

  if (keepAwake) {
    if (activeWakeLock) return;
    try {
      activeWakeLock = await nav.wakeLock.request('screen');
    } catch {
      activeWakeLock = null;
    }
  } else if (activeWakeLock) {
    try {
      await activeWakeLock.release();
    } catch {
      // Ignore release errors
    } finally {
      activeWakeLock = null;
    }
  }
}

export async function scheduleRestNotification(
  delaySec: number,
  title: string,
  body: string,
): Promise<void> {
  if (delaySec <= 2) return;
  if (!isCapacitorNative()) return;
  try {
    const perms = await LocalNotifications.checkPermissions();
    if (perms.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return;
    }
    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: REST_NOTIFICATION_ID,
          title,
          body,
          schedule: { at: new Date(Date.now() + delaySec * 1000), allowWhileIdle: true },
          sound: undefined,
        },
      ],
    });
  } catch {
    // Ignore notification permission / scheduling errors
  }
}

export async function cancelRestNotification(): Promise<void> {
  if (!isCapacitorNative()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] });
  } catch {
    // Ignore
  }
}

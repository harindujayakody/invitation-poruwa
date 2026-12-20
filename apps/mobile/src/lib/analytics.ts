// Web: Google Analytics through Firebase, when EXPO_PUBLIC_FIREBASE_CONFIG (the web app's config JSON) is set at build.
// Nothing personal is sent: screen paths with ids removed, and event names.
import { getAnalytics, isSupported, logEvent, type Analytics } from 'firebase/analytics';
import { initializeApp } from 'firebase/app';

let analytics: Promise<Analytics | null> | null = null;
function ga() {
  const raw = process.env.EXPO_PUBLIC_FIREBASE_CONFIG;
  if (!raw) return null;
  analytics ??= isSupported().then((ok) => (ok ? getAnalytics(initializeApp(JSON.parse(raw))) : null), () => null);
  return analytics;
}

export const cleanPath = (path: string) => path.replace(/\/[0-9a-f-]{8,}|\/sample-profile-\d+/gi, '/[id]');

export function screen(path: string) {
  void ga()?.then((a) => a && logEvent(a, 'screen_view' as string, { firebase_screen: cleanPath(path) }));
}

export function track(name: 'sign_in' | 'chat_start' | 'checkout_start', params?: Record<string, string | number>) {
  void ga()?.then((a) => a && logEvent(a, name as string, params));
}

// Crash reports are native only (Crashlytics); the web relies on the browser console.
export function recordError(_e: unknown) {}

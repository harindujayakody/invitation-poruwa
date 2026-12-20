// Native: Firebase Analytics and Crashlytics, when the build has the Firebase config files (see app.config.ts).
// Nothing personal is sent: screen paths with ids removed, and event names.
import Constants from 'expo-constants';

const on = !!Constants.expoConfig?.extra?.firebase;

/* eslint-disable @typescript-eslint/no-require-imports -- loaded only in builds that include Firebase */
const analytics = () => (on ? (require('@react-native-firebase/analytics') as typeof import('@react-native-firebase/analytics')) : null);
const crashlytics = () => (on ? (require('@react-native-firebase/crashlytics') as typeof import('@react-native-firebase/crashlytics')) : null);
/* eslint-enable @typescript-eslint/no-require-imports */

export const cleanPath = (path: string) => path.replace(/\/[0-9a-f-]{8,}|\/sample-profile-\d+/gi, '/[id]');

export function screen(path: string) {
  const a = analytics();
  if (a) void a.logScreenView(a.getAnalytics(), { screen_name: cleanPath(path), screen_class: cleanPath(path) });
}

export function track(name: 'sign_in' | 'chat_start' | 'checkout_start', params?: Record<string, string | number>) {
  const a = analytics();
  if (a) void a.logEvent(a.getAnalytics(), name as string, params);
}

export function recordError(e: unknown) {
  const c = crashlytics();
  if (c) c.recordError(c.getCrashlytics(), e instanceof Error ? e : new Error(String(e)));
}

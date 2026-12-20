import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import * as React from 'react';
import { Platform } from 'react-native';

import { api } from './api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

let current: string | null = null;

// Asks once after sign-in, then sends this phone's Expo push token to the API. Quietly does nothing when refused,
// on a simulator, or before the EAS project id is set.
export async function registerForPush() {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!Device.isDevice || !projectId) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'suba.lk', importance: 3 }); // 3 = default importance
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status === 'undetermined') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  current = data;
  await api('/push-tokens', { method: 'PUT', body: { token: data, platform: Platform.OS } }).catch(() => undefined);
}

// Before signing out, so the next person on this phone doesn't get these pushes.
export async function unregisterPush() {
  if (current) await api('/push-tokens', { method: 'DELETE', body: { token: current } }).catch(() => undefined);
  current = null;
}

// Tapping a push opens the screen it's about: a chat, an ad, or Browse.
export function useNotificationLinks() {
  const last = Notifications.useLastNotificationResponse();
  React.useEffect(() => {
    const url = last?.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) router.push(url as Href);
  }, [last]);
}

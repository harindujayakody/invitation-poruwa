import { expoClient } from '@better-auth/expo/client';
import { phoneNumberClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

// Native keeps the session in SecureStore; the web build uses the browser's cookies.
export const authClient = createAuthClient({
  baseURL: API_URL,
  fetchOptions: { credentials: 'include' },
  plugins: [
    phoneNumberClient(),
    ...(Platform.OS === 'web' ? [] : [expoClient({ scheme: 'subalk', storagePrefix: 'suba', storage: SecureStore })]),
  ],
});

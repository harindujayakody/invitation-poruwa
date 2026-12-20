/// <reference types="node" />
import { existsSync } from 'node:fs';
import type { ConfigContext, ExpoConfig } from 'expo/config';

// Firebase (Analytics, Crashlytics) needs the project's config files, kept out of git.
// EAS builds get them from file environment variables; local builds read them from this folder.
const androidFile = process.env.GOOGLE_SERVICES_JSON ?? (existsSync('./google-services.json') ? './google-services.json' : undefined);
const iosFile = process.env.GOOGLE_SERVICE_INFO_PLIST ?? (existsSync('./GoogleService-Info.plist') ? './GoogleService-Info.plist' : undefined);
const firebase = !!(androidFile && iosFile);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  ios: { ...config.ios, ...(firebase ? { googleServicesFile: iosFile } : {}) },
  android: { ...config.android, ...(firebase ? { googleServicesFile: androidFile } : {}) },
  plugins: [
    ...(config.plugins ?? []),
    ...(firebase
      ? [
          '@react-native-firebase/app',
          '@react-native-firebase/crashlytics',
          // React Native Firebase needs static frameworks on iOS.
          ['expo-build-properties', { ios: { useFrameworks: 'static' } }] as [string, object],
        ]
      : []),
  ],
  extra: { ...config.extra, firebase },
});

import '@/global.css';
import '@/lib/i18n';
import '@/lib/interop';

import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { NotoSansSinhala_400Regular, NotoSansSinhala_500Medium, NotoSansSinhala_700Bold } from '@expo-google-fonts/noto-sans-sinhala';
import { NotoSansTamil_400Regular, NotoSansTamil_500Medium, NotoSansTamil_700Bold } from '@expo-google-fonts/noto-sans-tamil';
import { Poppins_600SemiBold, Poppins_700Bold } from '@expo-google-fonts/poppins';
import { screen } from '@/lib/analytics';
import { authClient } from '@/lib/auth';
import { registerForPush, useNotificationLinks } from '@/lib/notifications';
import { NAV_THEME } from '@/lib/theme';
import { MenuProvider } from '@/components/mobile-menu';
import { BottomNav, SideNav } from '@/components/tab-bar';
import { PortalHost } from '@rn-primitives/portal';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import * as React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const { data: session, isPending } = authClient.useSession();
  const path = usePathname();
  const wide = useWindowDimensions().width >= 768;
  const userId = session?.user.id;
  useNotificationLinks();
  React.useEffect(() => screen(path), [path]);
  React.useEffect(() => {
    if (userId) void registerForPush();
  }, [userId]);
  const [loaded, error] = useFonts({
    Poppins_600SemiBold,
    Poppins_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    NotoSansSinhala_400Regular,
    NotoSansSinhala_500Medium,
    NotoSansSinhala_700Bold,
    NotoSansTamil_400Regular,
    NotoSansTamil_500Medium,
    NotoSansTamil_700Bold,
  });

  React.useEffect(() => {
    if ((loaded || error) && !isPending) SplashScreen.hideAsync();
  }, [loaded, error, isPending]);

  if ((!loaded && !error) || isPending) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={NAV_THEME[scheme]}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <MenuProvider>
        <View className="flex-1 flex-row bg-background">
        {wide && <SideNav />}
        <View className="flex-1">
        {/* Global push transition for every stack page; pages also fade up on enter (see Screen). */}
        <Stack screenOptions={{ headerShown: false, animation: 'ios_from_right', gestureEnabled: true }}>
          {/* Guests can browse ads and read the legal pages; everything else needs an account. */}
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="profile/[id]" />
          <Stack.Protected guard={!!session}>
            <Stack.Screen name="chat/[id]" options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="profile-edit" options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="moderation" />
            <Stack.Screen name="report/[id]" options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="blocked" />
            <Stack.Screen name="plans" />
          </Stack.Protected>
          <Stack.Protected guard={!session}>
            <Stack.Screen name="sign-in" options={{ animation: 'slide_from_bottom' }} />
          </Stack.Protected>
          <Stack.Screen name="legal/[doc]" />
        </Stack>
        </View>
        </View>
        {!wide && <BottomNav />}
        </MenuProvider>
        <PortalHost />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

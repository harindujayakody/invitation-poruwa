import { Tabs } from 'expo-router/tabs';

export default function TabsLayout() {
  // The root layout draws the navigation (BottomNav on phones, SideNav on wide screens) so it stays on every page.
  return (
    <Tabs tabBar={() => null} screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="messages" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

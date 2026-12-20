import { TabBar } from '@/components/tab-bar';
import { Tabs } from 'expo-router/tabs';
import { useWindowDimensions } from 'react-native';

export default function TabsLayout() {
  // Wide screens get the root layout's SideNav, which stays on every page.
  const wide = useWindowDimensions().width >= 768;
  return (
    <Tabs tabBar={(props) => (wide ? null : <TabBar {...props} />)} screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="messages" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

import { TabBar } from '@/components/tab-bar';
import { Tabs } from 'expo-router/tabs';
import { useWindowDimensions } from 'react-native';

export default function TabsLayout() {
  const wide = useWindowDimensions().width >= 768;
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} vertical={wide} />}
      screenOptions={{ headerShown: false, animation: 'shift', tabBarPosition: wide ? 'left' : 'bottom' }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="interests" />
      <Tabs.Screen name="messages" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

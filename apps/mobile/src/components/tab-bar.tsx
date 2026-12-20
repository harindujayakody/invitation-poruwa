import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api } from '@/lib/api';
import type { Counts } from '@/lib/people';
import { cn } from '@/lib/utils';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Heart, House, MessageCircle, Search, UserRound, type LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const TABS: Record<string, { icon: LucideIcon; label: string }> = {
  index: { icon: House, label: 'tabs.home' },
  search: { icon: Search, label: 'tabs.search' },
  interests: { icon: Heart, label: 'tabs.interests' },
  messages: { icon: MessageCircle, label: 'tabs.messages' },
  profile: { icon: UserRound, label: 'tabs.profile' },
};

const spring = { damping: 18, stiffness: 240 };

// Interests waiting and unread messages, refreshed on every tab switch and each minute. Zero until the profile is live.
function useCounts(tabIndex: number) {
  const [counts, setCounts] = React.useState<Counts>({ interests: 0, messages: 0 });
  React.useEffect(() => {
    const load = () => api<Counts>('/interests/counts').then(setCounts, () => setCounts({ interests: 0, messages: 0 }));
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [tabIndex]);
  return counts;
}

function TabItem({
  routeKey,
  name,
  focused,
  onPress,
  vertical,
  badge,
}: {
  routeKey: string;
  name: string;
  focused: boolean;
  onPress: () => void;
  vertical: boolean;
  badge: number;
}) {
  const { t } = useTranslation();
  const tab = TABS[name];
  const bounce = useSharedValue(1);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: bounce.get() }] }));

  React.useEffect(() => {
    // Little pop when a tab becomes active.
    if (focused) bounce.set(withSequence(withTiming(0.82, { duration: 90 }), withSpring(1, { damping: 8, stiffness: 260 })));
  }, [focused, bounce]);

  if (!tab) return null;
  const label = t(tab.label);
  const showLabel = vertical || focused;

  return (
    <Animated.View layout={LinearTransition.springify().damping(spring.damping).stiffness(spring.stiffness)} className={cn(!vertical && (focused ? 'flex-[2.2]' : 'flex-1'))}>
      <Pressable
        key={routeKey}
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        className={cn(
          'min-h-12 flex-row items-center gap-2 rounded-full',
          vertical ? 'px-4 py-3' : 'justify-center px-3',
          focused ? 'bg-secondary' : 'active:bg-muted'
        )}
      >
        <Animated.View style={iconStyle}>
          <Icon as={tab.icon} size={24} strokeWidth={focused ? 2.1 : 1.75} className={focused ? 'text-primary' : 'text-muted-foreground'} />
          {badge > 0 && !focused && (
            <View className="absolute -right-1.5 -top-1 h-4 min-w-4 items-center justify-center rounded-full border-2 border-card bg-primary px-0.5">
              <Text className="text-[9px] font-body-semibold text-primary-foreground" style={{ lineHeight: 11 }}>
                {badge > 99 ? '99+' : badge}
              </Text>
            </View>
          )}
        </Animated.View>
        {showLabel && (
          <Animated.View entering={FadeIn.duration(180).delay(60)} exiting={FadeOut.duration(100)} className="shrink">
            <Text numberOfLines={1} className={cn('text-sm font-body-semibold', focused ? 'text-primary' : 'text-muted-foreground')}>
              {label}
            </Text>
          </Animated.View>
        )}
        {vertical && badge > 0 && (
          <View className="ml-auto h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5">
            <Text className="text-xs font-body-semibold text-primary-foreground">{badge > 99 ? '99+' : badge}</Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

// Floating pill bar on phones; a side rail on tablets and desktop.
export function TabBar({ state, navigateToTab, vertical }: BottomTabBarProps & { vertical: boolean }) {
  const insets = useSafeAreaInsets();
  const counts = useCounts(state.index);
  const items = state.routes.map((route, i) => {
    const focused = state.index === i;
    const onPress = () => {
      if (!focused) navigateToTab(route.key);
    };
    return <TabItem key={route.key} routeKey={route.key} name={route.name} focused={focused} onPress={onPress} vertical={vertical} badge={counts[route.name as keyof Counts] ?? 0} />;
  });

  if (vertical) {
    return (
      <View className="w-60 gap-1 border-r border-border bg-card px-3" style={{ paddingTop: insets.top + 24 }} accessibilityRole="tablist">
        <Text className="mb-6 px-4 text-2xl font-heading-bold text-primary">suba.lk</Text>
        {items}
      </View>
    );
  }

  return (
    <View className="bg-background px-4 pt-2" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
      <View
        className="flex-row items-center gap-1 rounded-full border border-border bg-card p-1.5 shadow-lg shadow-primary/15"
        accessibilityRole="tablist"
      >
        {items}
      </View>
    </View>
  );
}

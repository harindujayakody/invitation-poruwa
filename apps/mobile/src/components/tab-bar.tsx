import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api } from '@/lib/api';
import { authClient } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { router, usePathname } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { MessageCircle, Search, UserRound, type LucideIcon } from 'lucide-react-native';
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
  index: { icon: Search, label: 'tabs.browse' },
  messages: { icon: MessageCircle, label: 'tabs.messages' },
  profile: { icon: UserRound, label: 'tabs.profile' },
};

const spring = { damping: 18, stiffness: 240 };

// Unread messages, refreshed on every tab switch and each minute. Zero for guests and until the profile is live.
function useUnread(refreshKey: string | number, signedIn: boolean) {
  const [unread, setUnread] = React.useState(0);
  React.useEffect(() => {
    if (!signedIn) return;
    const load = () => api<{ messages: number }>('/chats/unread').then((r) => setUnread(r.messages), () => setUnread(0));
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [refreshKey, signedIn]);
  return signedIn ? unread : 0;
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

// Floating pill bar on phones. On tablets and desktop the root layout shows SideNav instead.
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { data: session } = authClient.useSession();
  const unread = useUnread(state.index, !!session);
  return (
    <View className="bg-background px-4 pt-2" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
      <View
        className="flex-row items-center gap-1 rounded-full border border-border bg-card p-1.5 shadow-lg shadow-primary/15"
        accessibilityRole="tablist"
      >
        {state.routes.map((route, i) => (
          <TabItem
            key={route.key}
            routeKey={route.key}
            name={route.name}
            focused={state.index === i}
            onPress={() => state.index !== i && navigateToTab(route.key)}
            vertical={false}
            badge={route.name === 'messages' ? unread : 0}
          />
        ))}
      </View>
    </View>
  );
}

const TAB_PATHS = { index: '/', messages: '/messages', profile: '/profile' } as const;

// Which tab a page belongs to, so the sidebar stays highlighted on inner pages (an ad counts as Browse).
function tabOf(path: string): keyof typeof TAB_PATHS | null {
  if (path === '/' || path.startsWith('/profile/')) return 'index';
  if (path.startsWith('/messages') || path.startsWith('/chat/')) return 'messages';
  if (['/profile', '/profile-edit', '/plans', '/blocked'].some((p) => path === p)) return 'profile';
  return null;
}

// Side rail on tablets and desktop, kept by the root layout on every page so it never disappears or reloads.
export function SideNav() {
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const { data: session } = authClient.useSession();
  const unread = useUnread(path, !!session);
  const current = tabOf(path);
  return (
    <View className="w-60 gap-1 border-r border-border bg-card px-3" style={{ paddingTop: insets.top + 24 }} accessibilityRole="tablist">
      <Pressable onPress={() => router.navigate('/')} accessibilityRole="link" className="mb-6 self-start px-4">
        <Text className="text-2xl font-heading-bold text-primary">suba.lk</Text>
      </Pressable>
      {(Object.keys(TAB_PATHS) as (keyof typeof TAB_PATHS)[]).map((name) => (
        <TabItem
          key={name}
          routeKey={name}
          name={name}
          focused={current === name}
          onPress={() => path !== TAB_PATHS[name] && router.navigate(TAB_PATHS[name])}
          vertical
          badge={name === 'messages' ? unread : 0}
        />
      ))}
    </View>
  );
}

import { AccountCard } from '@/components/account-card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api } from '@/lib/api';
import { authClient } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { router, usePathname } from 'expo-router';
import { MessageCircle, Search, UserRound, type LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Pressable, View } from 'react-native';
import Animated, {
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

function Badge({ count, className }: { count: number; className?: string }) {
  return (
    <View className={cn('h-4 min-w-4 items-center justify-center rounded-full border-2 border-card bg-primary px-0.5', className)}>
      <Text className="text-[9px] font-body-semibold text-primary-foreground" style={{ lineHeight: 11 }}>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}

// Little pop on the icon when its tab becomes active.
function usePop(focused: boolean) {
  const scale = useSharedValue(1);
  React.useEffect(() => {
    if (focused) scale.set(withSequence(withTiming(0.82, { duration: 90 }), withSpring(1, { damping: 8, stiffness: 260 })));
  }, [focused, scale]);
  return useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
}

type ItemProps = { name: string; focused: boolean; onPress: () => void; badge: number };

// One row of the side rail on tablets and desktop.
function SideItem({ name, focused, onPress, badge }: ItemProps) {
  const { t } = useTranslation();
  const iconStyle = usePop(focused);
  const tab = TABS[name];
  if (!tab) return null;
  const label = t(tab.label);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      className={cn('min-h-12 flex-row items-center gap-2 rounded-full px-4 py-3', focused ? 'bg-secondary' : 'active:bg-muted')}
    >
      <Animated.View style={iconStyle}>
        <Icon as={tab.icon} size={22} strokeWidth={focused ? 2.1 : 1.75} className={focused ? 'text-primary' : 'text-muted-foreground'} />
      </Animated.View>
      <Text numberOfLines={1} className={cn('shrink text-sm font-body-semibold', focused ? 'text-primary' : 'text-muted-foreground')}>
        {label}
      </Text>
      {badge > 0 && (
        <View className="ml-auto h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5">
          <Text className="text-xs font-body-semibold text-primary-foreground">{badge > 99 ? '99+' : badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

// One slot of the phone bottom bar: icon in a pill that fills in when active, label underneath.
function BottomItem({ name, focused, onPress, badge }: ItemProps) {
  const { t } = useTranslation();
  const iconStyle = usePop(focused);
  const tab = TABS[name];
  if (!tab) return null;
  const label = t(tab.label);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={badge > 0 ? `${label}, ${badge}` : label}
      className="flex-1 items-center gap-1 py-1.5"
    >
      <View className="h-8 w-16 items-center justify-center">
        {focused && <View className="absolute inset-0 rounded-full bg-secondary" />}
        <Animated.View style={iconStyle}>
          <Icon as={tab.icon} size={22} strokeWidth={focused ? 2.1 : 1.75} className={focused ? 'text-primary' : 'text-muted-foreground'} />
          {badge > 0 && <Badge count={badge} className="absolute -right-2 -top-1" />}
        </Animated.View>
      </View>
      <Text numberOfLines={1} className={cn('text-[11px]', focused ? 'font-body-semibold text-primary' : 'font-body-medium text-muted-foreground')}>
        {label}
      </Text>
    </Pressable>
  );
}

export const TAB_PATHS = { index: '/', messages: '/messages', profile: '/profile' } as const;

// Which tab a page belongs to, so the sidebar stays highlighted on inner pages (an ad counts as Browse).
export function tabOf(path: string): keyof typeof TAB_PATHS | null {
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
    <View className="w-60 gap-1 border-r border-border bg-card px-3" style={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }} accessibilityRole="tablist">
      <Pressable onPress={() => router.navigate('/')} accessibilityRole="link" className="mb-6 self-start px-4">
        <Text className="text-2xl font-heading-bold text-primary">suba.lk</Text>
      </Pressable>
      {(Object.keys(TAB_PATHS) as (keyof typeof TAB_PATHS)[]).map((name) => (
        <SideItem
          key={name}
          name={name}
          focused={current === name}
          onPress={() => path !== TAB_PATHS[name] && router.navigate(TAB_PATHS[name])}
          badge={name === 'messages' ? unread : 0}
        />
      ))}
      <View className="flex-1" />
      <AccountCard />
    </View>
  );
}

// Bottom navigation on phones, kept by the root layout on every page like SideNav on wide screens.
// Hidden while typing, and in a chat thread, where the message box sits at the bottom.
export function BottomNav() {
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const { data: session } = authClient.useSession();
  const unread = useUnread(path, !!session);
  const current = tabOf(path);
  const [typing, setTyping] = React.useState(false);
  React.useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  if (typing || path.startsWith('/chat/')) return null;
  return (
    <View
      className="flex-row border-t border-border bg-card px-2 pt-1.5 shadow-lg shadow-primary/10"
      style={{ paddingBottom: Math.max(insets.bottom, 8) }}
      accessibilityRole="tablist"
    >
      {(Object.keys(TAB_PATHS) as (keyof typeof TAB_PATHS)[]).map((name) => (
        <BottomItem
          key={name}
          name={name}
          focused={current === name}
          onPress={() => path !== TAB_PATHS[name] && router.navigate(TAB_PATHS[name])}
          badge={name === 'messages' ? unread : 0}
        />
      ))}
    </View>
  );
}

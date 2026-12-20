import { AccountCard } from '@/components/account-card';
import { TAB_PATHS, TABS, tabOf } from '@/components/tab-bar';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { authClient } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { router, usePathname, type Href } from 'expo-router';
import { Crown, FileText, Menu, PenLine, ShieldCheck, X, type LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const MenuContext = React.createContext<{ open: () => void }>({ open: () => {} });

// Phones only: wide screens already show the side rail.
const useNarrow = () => useWindowDimensions().width < 768;

// Holds the drawer above every page, so any page's MenuButton can open it.
export function MenuProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const narrow = useNarrow();
  const value = React.useMemo(
    () => ({
      open: () => {
        setMounted(true);
        setOpen(true);
      },
    }),
    [],
  );
  React.useEffect(() => {
    if (!open || Platform.OS !== 'android') return;
    // Android back button closes the drawer before leaving the page.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (setOpen(false), true));
    return () => sub.remove();
  }, [open]);
  return (
    <MenuContext.Provider value={value}>
      {children}
      {mounted && narrow && <Drawer open={open} onClose={() => setOpen(false)} onClosed={() => setMounted(false)} />}
    </MenuContext.Provider>
  );
}

export function MenuButton() {
  const { t } = useTranslation();
  const { open } = React.useContext(MenuContext);
  if (!useNarrow()) return null;
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={t('menu.open')}
      className="-ml-2 h-11 w-11 items-center justify-center rounded-full active:bg-muted"
    >
      <Icon as={Menu} size={24} className="text-foreground" />
    </Pressable>
  );
}

// Page title with the menu button in front of it on phones.
export function PageTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View className="flex-row items-center gap-1 pt-2">
      <MenuButton />
      <Text variant="h2" className="flex-1">
        {title}
      </Text>
      {right}
    </View>
  );
}

function Item({ icon, label, active, danger, onPress }: { icon: LucideIcon; label: string; active?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityState={{ selected: !!active }}
      className={cn('min-h-12 flex-row items-center gap-3 rounded-full px-4', active ? 'bg-secondary' : 'active:bg-muted')}
    >
      <Icon as={icon} size={20} strokeWidth={active ? 2.1 : 1.75} className={active ? 'text-primary' : danger ? 'text-destructive' : 'text-muted-foreground'} />
      <Text className={cn('text-[15px] font-body-medium', active ? 'font-body-semibold text-primary' : danger ? 'text-destructive' : 'text-foreground')}>{label}</Text>
    </Pressable>
  );
}

const PANEL = 288;

function Drawer({ open, onClose, onClosed }: { open: boolean; onClose: () => void; onClosed: () => void }) {
  const { t } = useTranslation();
  // 0 closed, 1 open. Drives both the backdrop and the panel; unmounts once the close finishes.
  const progress = useSharedValue(0);
  React.useEffect(() => {
    progress.set(
      withTiming(open ? 1 : 0, { duration: open ? 260 : 200, easing: Easing.out(Easing.cubic) }, (done) => {
        if (done && !open) runOnJS(onClosed)();
      }),
    );
  }, [open, progress, onClosed]);
  // Layout lives inside the animated styles: Android keeps only the animated style on an Animated.View.
  const backdrop = useAnimatedStyle(() => ({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: progress.get() }));
  const panel = useAnimatedStyle(() => ({
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: PANEL,
    maxWidth: '85%',
    transform: [{ translateX: (progress.get() - 1) * PANEL }],
  }));
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const current = tabOf(path);
  const { data: session } = authClient.useSession();
  const go = (href: Href) => {
    onClose();
    router.navigate(href);
  };
  const tabs = Object.keys(TAB_PATHS) as (keyof typeof TAB_PATHS)[];

  return (
    <View className="absolute inset-0 z-50" accessibilityViewIsModal pointerEvents={open ? 'auto' : 'none'}>
      {/* Animated views take only an animated style; their classes go on a plain child. */}
      <Animated.View style={backdrop}>
        <Pressable className="flex-1 bg-black/40" onPress={onClose} accessibilityRole="button" accessibilityLabel={t('menu.close')} />
      </Animated.View>
      <Animated.View style={panel}>
        <View className="flex-1 gap-1 bg-card px-3 shadow-2xl" style={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }}>
        <View className="mb-4 flex-row items-center justify-between pl-4">
          <Text className="text-2xl font-heading-bold text-primary">suba.lk</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('menu.close')} className="h-11 w-11 items-center justify-center rounded-full active:bg-muted">
            <Icon as={X} size={22} className="text-muted-foreground" />
          </Pressable>
        </View>
        {tabs.map((name) => (
          <Item key={name} icon={TABS[name].icon} label={t(TABS[name].label)} active={current === name} onPress={() => go(TAB_PATHS[name])} />
        ))}
        <View className="mx-4 my-3 h-px bg-border" />
        {session && <Item icon={PenLine} label={t('profile.edit')} active={path === '/profile-edit'} onPress={() => go('/profile-edit')} />}
        <Item icon={Crown} label={t('plans.title')} active={path === '/plans'} onPress={() => go(session ? '/plans' : '/sign-in')} />
        <Item icon={ShieldCheck} label={t('legal.titles.safety')} active={path === '/legal/safety'} onPress={() => go('/legal/safety')} />
        <Item icon={FileText} label={t('legal.titles.terms')} active={path === '/legal/terms'} onPress={() => go('/legal/terms')} />
        <Item icon={FileText} label={t('legal.titles.privacy')} active={path === '/legal/privacy'} onPress={() => go('/legal/privacy')} />
        <View className="flex-1" />
        <AccountCard onNavigate={onClose} />
        </View>
      </Animated.View>
    </View>
  );
}

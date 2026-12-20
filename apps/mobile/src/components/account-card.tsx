import { LockedPhoto } from '@/components/locked-photo';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { authClient } from '@/lib/auth';
import { unregisterPush } from '@/lib/notifications';
import { tintFor, useApi } from '@/lib/people';
import type { Photo } from '@/lib/photos';
import type { MyProfile } from '@/lib/profile';
import { router, type Href } from 'expo-router';
import { LogIn, LogOut } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, View } from 'react-native';

export async function signOut() {
  await unregisterPush();
  await authClient.signOut();
  router.replace('/');
}

// Bottom of the side rail and the phone menu: who is signed in, with one-tap sign out; for guests, a clear way in.
export function AccountCard({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  const { data: session } = authClient.useSession();
  // Not useMyProfile: this sits outside any page, where focus effects can't run.
  // shortcut: loads once per sign-in, so a renamed profile shows after a reload; refresh on profile save if that matters.
  const my = useApi<{ profile: MyProfile | null }>(session ? '/profiles/me' : null);
  const profile = my.data?.profile;
  const photos = useApi<{ photos: Photo[] }>(profile ? `/photos?profileId=${encodeURIComponent(profile.id)}` : null);
  const go = (href: Href) => {
    onNavigate?.();
    router.navigate(href);
  };

  if (!session) {
    return (
      <View className="gap-3 rounded-2xl border border-border bg-background p-4">
        <View className="gap-1">
          <Text className="font-body-semibold">{t('account.guestTitle')}</Text>
          <Text variant="muted" className="text-sm">
            {t('account.guestBody')}
          </Text>
        </View>
        <Button className="h-11 rounded-full" onPress={() => go('/sign-in')}>
          <Icon as={LogIn} size={18} />
          <Text>{t('ads.signIn')}</Text>
        </Button>
      </View>
    );
  }

  const phone = (session.user as { phoneNumber?: string }).phoneNumber ?? '';
  const name = profile ? [profile.displayName, profile.lastName].filter(Boolean).join(' ') : t('account.newMember');
  const photo = photos.data?.photos[0]?.url;
  return (
    <View className="flex-row items-center gap-1 rounded-2xl border border-border bg-background p-1.5">
      <Pressable
        onPress={() => go('/profile')}
        accessibilityRole="link"
        accessibilityLabel={t('account.open', { name })}
        className="flex-1 flex-row items-center gap-3 rounded-xl p-1.5 active:bg-muted"
      >
        {photo ? (
          <Image source={{ uri: photo }} className="h-10 w-10 rounded-full bg-muted" accessibilityIgnoresInvertColors />
        ) : (
          <LockedPhoto name={name} tint={tintFor(profile?.id ?? session.user.id)} size="sm" locked={false} className="h-10 w-10 rounded-full" />
        )}
        <View className="flex-1">
          <Text numberOfLines={1} className="font-body-semibold">
            {name}
          </Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {phone}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={() => {
          onNavigate?.();
          void signOut();
        }}
        accessibilityRole="button"
        accessibilityLabel={t('profile.signOut')}
        className="h-10 w-10 items-center justify-center rounded-full active:bg-muted"
      >
        <Icon as={LogOut} size={18} className="text-muted-foreground" />
      </Pressable>
    </View>
  );
}

import { LockedPhoto } from '@/components/locked-photo';
import { PressableScale } from '@/components/pressable-scale';
import { Screen } from '@/components/screen';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { authClient } from '@/lib/auth';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { shortTime, toCard, useApi, type ChatSummary } from '@/lib/people';
import { router } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

export default function MessagesScreen() {
  const { t, i18n } = useTranslation();
  const { data: session } = authClient.useSession();
  const { data, error } = useApi<ChatSummary[]>(session ? '/chats' : null);
  if (!session)
    return (
      <Screen>
        <Text variant="h2" className="pt-2">
          {t('messages.title')}
        </Text>
        <SignInPrompt title={t('guest.messagesTitle')} body={t('guest.messagesBody')} action={t('ads.signIn')} />
      </Screen>
    );
  return (
    <Screen>
      <Text variant="h2" className="pt-2">
        {t('messages.title')}
      </Text>
      <View className="flex-row items-center gap-2 rounded-lg bg-success-soft p-3">
        <Icon as={ShieldCheck} size={20} className="text-success" />
        <Text className="flex-1 text-sm text-success">{t('messages.hint')}</Text>
      </View>
      <View className="gap-2">
        {(error || data?.length === 0) && (
          <Animated.View entering={FadeIn} className="items-center rounded-xl border border-dashed border-border p-8">
            <Text variant="muted" className="text-center">
              {error === 'profile_not_live' ? t('messages.notLive') : error ? t('common.error') : t('messages.empty')}
            </Text>
          </Animated.View>
        )}
        {data?.map((c) => {
          const p = toCard(c.profile, t);
          const preview = c.last ? (c.last.mine ? t('messages.you', { text: c.last.body }) : c.last.body) : t('messages.hint');
          return (
            <PressableScale
              key={c.id}
              onPress={() => router.push(`/chat/${c.id}`)}
              accessibilityRole="button"
              accessibilityLabel={p.name}
              className="min-h-[76px] flex-row items-center gap-3 rounded-xl border border-border bg-card p-3"
            >
              <LockedPhoto name={p.name} tint={p.tint} size="sm" locked={false} className="h-14 w-14 rounded-full" />
              <View className="flex-1 gap-0.5">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="font-body-semibold">{p.name}</Text>
                  {c.last && <Text className="text-xs text-muted-foreground">{shortTime(c.last.createdAt, i18n.language)}</Text>}
                </View>
                <View className="flex-row items-center gap-2">
                  <Text numberOfLines={1} className={c.unread ? 'flex-1 text-sm font-body-medium text-foreground' : 'flex-1 text-sm text-muted-foreground'}>
                    {preview}
                  </Text>
                  {c.unread > 0 && (
                    <View className="h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5">
                      <Text className="text-xs font-body-semibold text-primary-foreground">{c.unread}</Text>
                    </View>
                  )}
                </View>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </Screen>
  );
}

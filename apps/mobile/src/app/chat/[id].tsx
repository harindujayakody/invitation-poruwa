import { LockedPhoto } from '@/components/locked-photo';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { api, ApiError } from '@/lib/api';
import { Chip } from '@/components/chip';
import { shortTime, toCard, useApi, type ChatMessage, type Sharing, type Thread } from '@/lib/people';
import { cn } from '@/lib/utils';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Flag, Images, SendHorizontal, ShieldAlert, Video } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

function IconButton({ icon, label, onPress, className }: { icon: typeof Video; label: string; onPress?: () => void; className?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} className={cn('h-11 w-11 items-center justify-center rounded-full active:bg-muted', className)}>
      <Icon as={icon} size={20} />
    </Pressable>
  );
}

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const { data, error, reload } = useApi<Thread>(`/chats/${encodeURIComponent(id)}`);
  // Messages I sent that the next poll hasn't brought back yet.
  const [mineNew, setMineNew] = React.useState<ChatMessage[]>([]);
  const [draft, setDraft] = React.useState('');
  const [closed, setClosed] = React.useState(false);
  // My latest sharing choice, shown at once while the next poll catches up.
  const [sharing, setSharing] = React.useState<Sharing | null>(null);
  const scroll = React.useRef<ScrollViewInstance>(null);

  useFocusEffect(
    React.useCallback(() => {
      const timer = setInterval(reload, 5000);
      return () => clearInterval(timer);
    }, [reload])
  );

  if (error === 'not_found') {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-background p-6">
        <Text variant="muted">{t('detail.unavailable')}</Text>
      </SafeAreaView>
    );
  }
  if (!data) {
    return (
      <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-background">
        <View className="w-full max-w-3xl flex-row items-center gap-3 self-center border-b border-border px-4 py-3">
          <Skeleton className="h-10 w-10 rounded-full" />
          <Skeleton className="h-4 w-32" />
        </View>
        <View className="w-full max-w-3xl gap-3 self-center p-4">
          <Skeleton className="h-10 w-1/2 rounded-2xl" />
          <Skeleton className="h-10 w-2/5 self-end rounded-2xl" />
          <Skeleton className="h-10 w-3/5 rounded-2xl" />
        </View>
      </SafeAreaView>
    );
  }

  const p = data.profile && toCard(data.profile, t);
  const known = new Set(data.messages.map((m) => m.id));
  const messages = [...data.messages, ...mineNew.filter((m) => !known.has(m.id))];
  const canSend = !!p && !closed;
  const share = sharing ?? data.sharing;
  const toggleShare = async () => {
    const next = await api<Sharing>(`/chats/${data.id}/sharing`, { method: 'PUT', body: { photos: !share.mine.photos } }).catch(() => null);
    if (next) setSharing(next);
  };

  const send = async () => {
    const body = draft.trim();
    if (!body || !canSend) return;
    setDraft('');
    try {
      const m = await api<ChatMessage>(`/chats/${data.id}/messages`, { method: 'POST', body: { body } });
      setMineNew((x) => [...x, m]);
    } catch (e) {
      setDraft(body);
      if (e instanceof ApiError && e.code === 'unavailable') setClosed(true);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-background">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View className="w-full max-w-3xl flex-row items-center gap-2 self-center border-b border-border px-2 py-2">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/messages'))} />
          {p ? (
            <Pressable onPress={() => router.push(`/profile/${p.id}`)} className="flex-1 flex-row items-center gap-3" accessibilityRole="button">
              <LockedPhoto name={p.name} tint={p.tint} size="sm" locked={false} className="h-10 w-10 rounded-full" />
              <View>
                <Text className="font-body-semibold">{p.name}</Text>
                <Text className="text-xs text-muted-foreground">{p.abroad ?? p.city}</Text>
              </View>
            </Pressable>
          ) : (
            <View className="flex-1" />
          )}
          <IconButton icon={Video} label={t('messages.videoCall')} />
          {p && <IconButton icon={Flag} label={t('messages.report')} onPress={() => router.push(`/report/${p.id}`)} />}
        </View>

        <ScrollView
          ref={scroll}
          className="flex-1"
          contentContainerClassName="w-full max-w-3xl self-center gap-2 p-4"
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        >
          <Animated.View entering={FadeInDown.duration(300)} className="mb-3 flex-row gap-3 rounded-xl border border-gold/30 bg-gold-soft p-3">
            <Icon as={ShieldAlert} size={20} className="text-gold" />
            <View className="flex-1 gap-0.5">
              <Text className="text-sm font-body-semibold text-gold">{t('messages.safetyTitle')}</Text>
              <Text className="text-sm text-gold">{t('messages.safety')}</Text>
            </View>
          </Animated.View>
          {p && (
            <View className="mb-3 gap-2 rounded-xl border border-border bg-card p-3">
              <Text className="text-sm font-body-semibold">{t('chat.shareTitle')}</Text>
              <View className="flex-row flex-wrap gap-2">
                <Chip label={t('chat.sharePhotos')} selected={share.mine.photos} onPress={toggleShare} />
              </View>
              <View className="flex-row items-center gap-2">
                <Icon as={Images} size={16} className={share.photos ? 'text-success' : 'text-muted-foreground'} />
                <Text variant="muted" className="flex-1 text-xs">
                  {share.photos
                    ? t('chat.photosOpen')
                    : share.theirs.photos
                      ? t('chat.photosTheyShared', { name: p.name })
                      : share.mine.photos
                        ? t('chat.photosWaiting', { name: p.name })
                        : t('chat.photosClosed')}
                </Text>
              </View>
            </View>
          )}
          {messages.map((m) => (
            <Animated.View
              key={m.id}
              entering={FadeInUp.duration(220)}
              className={cn('max-w-[80%] gap-1 rounded-2xl px-4 py-2.5', m.mine ? 'self-end rounded-br-md bg-primary' : 'self-start rounded-bl-md border border-border bg-card')}
            >
              <Text className={m.mine ? 'text-primary-foreground' : ''}>{m.body}</Text>
              <Text className={cn('text-[11px]', m.mine ? 'text-primary-foreground/75' : 'text-muted-foreground')}>{shortTime(m.createdAt, i18n.language)}</Text>
              {!m.mine && m.flags.length > 0 && (
                <View className="mt-1 flex-row gap-2 rounded-lg bg-gold-soft p-2">
                  <Icon as={ShieldAlert} size={16} className="text-gold" />
                  <Text className="flex-1 text-xs text-gold">{t('messages.flagged')}</Text>
                </View>
              )}
            </Animated.View>
          ))}
          {!canSend && <Text className="mt-2 text-center text-sm text-muted-foreground">{t('messages.unavailable')}</Text>}
        </ScrollView>

        <View className="w-full max-w-3xl flex-row items-center gap-2 self-center border-t border-border px-3 py-2">
          <Input
            value={draft}
            onChangeText={setDraft}
            placeholder={t('messages.placeholder')}
            accessibilityLabel={t('messages.placeholder')}
            onSubmitEditing={send}
            editable={canSend}
            maxLength={2000}
            returnKeyType="send"
            className="h-12 flex-1 rounded-full bg-card px-5"
          />
          <Pressable
            onPress={send}
            disabled={!draft.trim() || !canSend}
            accessibilityRole="button"
            accessibilityLabel={t('messages.send')}
            className={cn('h-12 w-12 items-center justify-center rounded-full bg-primary', (!draft.trim() || !canSend) && 'opacity-50')}
          >
            <Icon as={SendHorizontal} size={20} className="text-primary-foreground" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

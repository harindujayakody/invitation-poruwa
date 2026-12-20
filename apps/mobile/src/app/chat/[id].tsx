import { LockedPhoto } from '@/components/locked-photo';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { conversationById, profileById, type Message } from '@/lib/mock';
import { cn } from '@/lib/utils';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Flag, SendHorizontal, ShieldAlert, Video } from 'lucide-react-native';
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
  const { t } = useTranslation();
  const convo = conversationById(id);
  const p = convo && profileById(convo.profileId);
  const [messages, setMessages] = React.useState<Message[]>(convo?.messages ?? []);
  const [draft, setDraft] = React.useState('');
  const scroll = React.useRef<ScrollViewInstance>(null);
  if (!convo || !p) return null;

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setMessages((m) => [...m, { id: `${Date.now()}`, fromMe: true, text, time: 'now' }]);
    setDraft('');
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-background">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View className="w-full max-w-3xl flex-row items-center gap-2 self-center border-b border-border px-2 py-2">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/messages'))} />
          <Pressable onPress={() => router.push(`/profile/${p.id}`)} className="flex-1 flex-row items-center gap-3" accessibilityRole="button">
            <LockedPhoto name={p.name} tint={p.tint} size="sm" locked={false} className="h-10 w-10 rounded-full" />
            <View>
              <Text className="font-body-semibold">{p.name}</Text>
              <Text className="text-xs text-success">{p.lastActive ? t('common.activeAgo', { time: p.lastActive }) : t('common.activeNow')}</Text>
            </View>
          </Pressable>
          <IconButton icon={Video} label={t('messages.videoCall')} />
          <IconButton icon={Flag} label={t('messages.report')} />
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
          {messages.map((m, i) => (
            <Animated.View
              key={m.id}
              entering={FadeInUp.duration(220).delay(i < convo.messages.length ? i * 40 : 0)}
              className={cn('max-w-[80%] gap-1 rounded-2xl px-4 py-2.5', m.fromMe ? 'self-end rounded-br-md bg-primary' : 'self-start rounded-bl-md border border-border bg-card')}
            >
              <Text className={m.fromMe ? 'text-primary-foreground' : ''}>{m.text}</Text>
              <Text className={cn('text-[11px]', m.fromMe ? 'text-primary-foreground/75' : 'text-muted-foreground')}>{m.time}</Text>
            </Animated.View>
          ))}
        </ScrollView>

        <View className="w-full max-w-3xl flex-row items-center gap-2 self-center border-t border-border px-3 py-2">
          <Input
            value={draft}
            onChangeText={setDraft}
            placeholder={t('messages.placeholder')}
            accessibilityLabel={t('messages.placeholder')}
            onSubmitEditing={send}
            returnKeyType="send"
            className="h-12 flex-1 rounded-full bg-card px-5"
          />
          <Pressable
            onPress={send}
            disabled={!draft.trim()}
            accessibilityRole="button"
            accessibilityLabel={t('messages.send')}
            className={cn('h-12 w-12 items-center justify-center rounded-full bg-primary', !draft.trim() && 'opacity-50')}
          >
            <Icon as={SendHorizontal} size={20} className="text-primary-foreground" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

import { LockedPhoto } from '@/components/locked-photo';
import { Screen } from '@/components/screen';
import { VerifiedBadges } from '@/components/verified-badges';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api, ApiError } from '@/lib/api';
import { INTERESTS_PER_DAY } from '@suba/shared';
import { toCard, useApi, type Connection, type PublicProfile } from '@/lib/people';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Flag, Heart, MapPin, MessageCircle, Moon, Quote, UsersRound } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3">
      <Text variant="label">{title}</Text>
      {children}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View className="w-1/2 gap-0.5 p-3">
      <Text variant="muted">{label}</Text>
      <Text className="font-body-medium">{value}</Text>
    </View>
  );
}

export default function ProfileDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { data, error } = useApi<PublicProfile>(`/people/profiles/${encodeURIComponent(id)}`);
  const link = useApi<Connection>(`/interests/with/${encodeURIComponent(id)}`);
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);
  const p = data ? toCard(data, t) : undefined;
  if (!p) {
    return error ? (
      <Screen edges={['top']}>
        <Text variant="muted" className="pt-6 text-center">
          {t('detail.unavailable')}
        </Text>
      </Screen>
    ) : null;
  }

  const state = link.data?.state;
  const sent = state === 'sent';
  // Sending, accepting or opening the chat, depending on where the two of us stand.
  const act = async () => {
    const c = link.data;
    if (!c) return;
    if (c.state === 'connected') return router.push(`/chat/${c.conversationId}`);
    setBusy(true);
    setFailure(null);
    try {
      const r =
        c.state === 'received'
          ? await api<{ conversationId: string }>(`/interests/${c.interestId}/accept`, { method: 'POST' })
          : await api<{ conversationId?: string }>('/interests', { method: 'POST', body: { profileId: id } });
      if (r.conversationId) router.push(`/chat/${r.conversationId}`);
      link.reload();
    } catch (e) {
      setFailure(e instanceof ApiError && e.code === 'daily_limit' ? t('interests.dailyLimit', { limit: INTERESTS_PER_DAY.free }) : t('common.error'));
    } finally {
      setBusy(false);
    }
  };
  const label =
    state === 'connected'
      ? t('interests.openChat')
      : state === 'received'
        ? t('common.acceptInterest')
        : sent
          ? t('common.interestSent')
          : t('common.sendInterest');

  const footer = (
    <View className="gap-2 border-t border-border bg-background px-5 pt-3" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
      {!!failure && <Text className="text-center text-sm text-destructive">{failure}</Text>}
      <Button
        size="lg"
        className="h-14 w-full max-w-3xl self-center rounded-full"
        disabled={!state || sent || busy}
        variant={sent ? 'secondary' : 'default'}
        onPress={act}
      >
        {sent ? (
          <Animated.View entering={ZoomIn.springify()}>
            <Icon as={Check} size={20} />
          </Animated.View>
        ) : (
          <Icon as={state === 'connected' ? MessageCircle : Heart} size={20} />
        )}
        <Text className="text-base">{label}</Text>
      </Button>
    </View>
  );

  return (
    <Screen edges={['top']} footer={footer} className="gap-7">
      <View>
        <LockedPhoto name={p.name} tint={p.tint} className="aspect-[4/5] w-full rounded-xl sm:aspect-[16/10]" />
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          className="absolute left-3 top-3 h-11 w-11 items-center justify-center rounded-full bg-white/90"
        >
          <Icon as={ArrowLeft} size={20} className="text-foreground" />
        </Pressable>
      </View>

      <View className="gap-3">
        <View className="flex-row flex-wrap items-baseline gap-x-2">
          <Text variant="h1">{p.name}</Text>
          <Text className="text-xl text-muted-foreground">{t('common.years', { count: p.age })}</Text>
        </View>
        <View className="flex-row items-center gap-1.5">
          <Icon as={MapPin} size={16} className="text-muted-foreground" />
          <Text variant="muted">
            {[p.profession, p.abroad ? `${p.city}, ${p.abroad}` : p.city, p.lastActive === undefined ? '' : p.lastActive ? t('common.activeAgo', { time: p.lastActive }) : t('common.activeNow')]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <VerifiedBadges badges={p.badges} />
        {p.managedBy && (
          <View className="flex-row items-center gap-2 rounded-lg bg-muted p-3">
            <Icon as={UsersRound} size={16} className="text-muted-foreground" />
            <Text variant="muted" className="flex-1">
              {t('detail.managedBy', { who: p.managedBy, name: p.name })}
            </Text>
          </View>
        )}
      </View>

      {!!p.about && (
        <Section title={t('detail.about')}>
          <Text className="leading-6">{p.about}</Text>
        </Section>
      )}

      {p.prompts.length > 0 && (
      <Section title={t('detail.prompts')}>
        <View className="gap-3">
          {p.prompts.map((pr) => (
            <View key={pr.q} className="gap-2 rounded-xl bg-secondary p-4">
              <Text className="text-sm font-body-semibold text-secondary-foreground">{pr.q}</Text>
              <View className="flex-row gap-2">
                <Icon as={Quote} size={16} className="text-primary" />
                <Text className="flex-1 font-heading text-lg leading-7">{pr.a}</Text>
              </View>
            </View>
          ))}
        </View>
      </Section>
      )}

      <Section title={t('detail.basics')}>
        <View className="flex-row flex-wrap rounded-xl border border-border bg-card">
          {!!p.heightCm && <Fact label={t('detail.height')} value={`${p.heightCm} cm`} />}
          <Fact label={t('detail.religion')} value={p.religion} />
          <Fact label={t('detail.motherTongue')} value={p.motherTongue} />
          <Fact label={t('detail.maritalStatus')} value={p.maritalStatus} />
          {!!p.education && <Fact label={t('detail.education')} value={p.education} />}
          {!!p.profession && <Fact label={t('detail.profession')} value={p.profession} />}
        </View>
      </Section>

      {!!p.family && (
        <Section title={t('detail.family')}>
          <Text className="leading-6">{p.family}</Text>
        </Section>
      )}

      {!!p.lookingFor && (
        <Section title={t('detail.lookingFor')}>
          <Text className="leading-6">{p.lookingFor}</Text>
        </Section>
      )}

      <Pressable accessibilityRole="button" className="min-h-14 flex-row items-center gap-3 rounded-xl border border-border bg-card p-4 active:bg-muted">
        <View className="h-10 w-10 items-center justify-center rounded-full bg-gold-soft">
          <Icon as={Moon} size={20} className="text-gold" />
        </View>
        <View className="flex-1">
          <Text className="font-body-medium">{t('detail.horoscope')}</Text>
          <Text variant="muted">{t('detail.horoscopeHint')}</Text>
        </View>
      </Pressable>

      <Pressable onPress={() => router.push(`/report/${p.id}`)} accessibilityRole="button" className="min-h-11 flex-row items-center gap-2 self-start">
        <Icon as={Flag} size={16} className="text-destructive" />
        <Text className="text-sm font-body-medium text-destructive">{t('detail.report')}</Text>
      </Pressable>
    </Screen>
  );
}

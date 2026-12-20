import { AdTag } from '@/components/ad-tag';
import { LockedPhoto } from '@/components/locked-photo';
import { PhotoGallery } from '@/components/photo-gallery';
import type { Photo } from '@/lib/photos';
import { Screen } from '@/components/screen';
import { VerifiedBadges } from '@/components/verified-badges';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api, ApiError } from '@/lib/api';
import { track } from '@/lib/analytics';
import { authClient } from '@/lib/auth';
import { toCard, useApi, type PublicProfile } from '@/lib/people';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Flag, LockKeyhole, Mail, MapPin, MessageCircle, Quote } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, View } from 'react-native';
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
  const { data: session } = authClient.useSession();
  const { data, error } = useApi<PublicProfile>(`/ads/${encodeURIComponent(id)}`);
  // 403 until both sides share photos in a chat; then the photos replace the placeholder.
  const { data: shown } = useApi<{ photos: Photo[] }>(session ? `/photos?profileId=${encodeURIComponent(id)}` : null);
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<{ text: string; plans?: boolean } | null>(null);
  const p = data ? toCard(data, t) : undefined;
  if (!p || !data) {
    return error ? (
      <Screen edges={['top']}>
        <Text variant="muted" className="pt-6 text-center">
          {t('detail.unavailable')}
        </Text>
      </Screen>
    ) : (
      // Same Screen as the loaded page, so the content swaps in without a second fade.
      <Screen edges={['top']} className="gap-7">
        <Skeleton className="aspect-[4/5] w-full sm:aspect-[16/10]" />
        <View className="gap-3">
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </View>
        <Skeleton className="h-24 w-full" />
      </Screen>
    );
  }

  // Opens the chat with this ad, starting it if needed. Guests go to sign-in first.
  const message = async () => {
    if (!session) return router.push('/sign-in');
    setBusy(true);
    setFailure(null);
    try {
      const r = await api<{ id: string }>('/chats', { method: 'POST', body: { profileId: id } });
      track('chat_start');
      router.push(`/chat/${r.id}`);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      if (code === 'daily_limit') setFailure({ text: t('chat.dailyLimit', { limit: Number((e as ApiError).body.limit ?? 5) }), plans: true });
      else if (code === 'profile_not_live') setFailure({ text: t('chat.needProfile') });
      else setFailure({ text: t('common.error') });
    } finally {
      setBusy(false);
    }
  };

  const footer = (
    <View className="gap-2 border-t border-border bg-background px-5 pt-3" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
      {!!failure && (
        <Text className="text-center text-sm text-destructive">
          {failure.text}
          {failure.plans && (
            <Text className="text-sm font-body-semibold text-primary underline" onPress={() => router.push('/plans')}>
              {' '}
              {t('plans.seePlans')}
            </Text>
          )}
        </Text>
      )}
      {data.sample ? (
        <Text variant="muted" className="text-center">
          {t('ads.sampleNote')}
        </Text>
      ) : (
        <Button size="lg" className="h-14 w-full max-w-3xl self-center rounded-full" disabled={busy} onPress={message}>
          <Icon as={session ? MessageCircle : LockKeyhole} size={20} />
          <Text className="text-base">{session ? t('chat.message') : t('chat.signInToMessage')}</Text>
        </Button>
      )}
    </View>
  );

  return (
    <Screen edges={['top']} footer={footer} className="gap-7">
      <View>
        {shown?.photos.length ? (
          <PhotoGallery photos={shown.photos} name={p.name} />
        ) : (
          <LockedPhoto name={p.name} tint={p.tint} className="aspect-[4/5] w-full rounded-xl sm:aspect-[16/10]" />
        )}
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
        <AdTag profile={p} />
        {data.contactEmail ? (
          <Pressable
            onPress={() => Linking.openURL(`mailto:${data.contactEmail}`)}
            accessibilityRole="link"
            className="min-h-11 flex-row items-center gap-2 self-start rounded-full bg-secondary px-4"
          >
            <Icon as={Mail} size={16} className="text-primary" />
            <Text className="text-sm font-body-semibold text-primary">{data.contactEmail}</Text>
          </Pressable>
        ) : (
          !session && (
            <Pressable onPress={() => router.push('/sign-in')} accessibilityRole="button" className="flex-row items-center gap-2 rounded-lg bg-muted p-3">
              <Icon as={LockKeyhole} size={16} className="text-muted-foreground" />
              <Text variant="muted" className="flex-1">
                {t('detail.guestHidden')}
              </Text>
            </Pressable>
          )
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
          {!!p.caste && <Fact label={t('setup.caste')} value={p.caste} />}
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

      {!!session && (
        <Pressable onPress={() => router.push(`/report/${p.id}`)} accessibilityRole="button" className="min-h-11 flex-row items-center gap-2 self-start">
          <Icon as={Flag} size={16} className="text-destructive" />
          <Text className="text-sm font-body-medium text-destructive">{t('detail.report')}</Text>
        </Pressable>
      )}
    </Screen>
  );
}

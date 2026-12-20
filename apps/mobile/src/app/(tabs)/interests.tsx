import { ProfileRow } from '@/components/profile-row';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api } from '@/lib/api';
import { shortTime, toCard, useApi, type Inboxes, type InterestItem } from '@/lib/people';
import { router } from 'expo-router';
import { Clock, Heart, MessageCircle, Quote } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOutLeft, LinearTransition } from 'react-native-reanimated';

type TabKey = 'received' | 'sent' | 'accepted';

function InterestCard({ item, kind, onRespond }: { item: InterestItem; kind: TabKey; onRespond: (accept: boolean) => void }) {
  const { t, i18n } = useTranslation();
  const profile = toCard(item.profile, t);
  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-2">
      <ProfileRow
        profile={profile}
        onPress={() => router.push(`/profile/${profile.id}`)}
        subtitle={[profile.profession || profile.city, shortTime(item.createdAt, i18n.language)].join(' · ')}
      />
      {!!item.note && (
        <View className="mx-2 flex-row gap-2 rounded-lg bg-secondary p-3">
          <Icon as={Quote} size={16} className="text-secondary-foreground" />
          <Text className="flex-1 text-sm text-secondary-foreground">{item.note}</Text>
        </View>
      )}
      <View className="flex-row gap-2 px-2 pb-2">
        {kind === 'received' && (
          <>
            <Button variant="outline" className="h-11 flex-1 rounded-full" onPress={() => onRespond(false)}>
              <Text>{t('common.decline')}</Text>
            </Button>
            <Button className="h-11 flex-1 rounded-full" onPress={() => onRespond(true)}>
              <Icon as={Heart} size={16} />
              <Text>{t('common.accept')}</Text>
            </Button>
          </>
        )}
        {kind === 'sent' && (
          <View className="h-11 flex-1 flex-row items-center gap-2 px-2">
            <Icon as={Clock} size={16} className="text-muted-foreground" />
            <Text variant="muted">{t('interests.waiting')}</Text>
          </View>
        )}
        {kind === 'accepted' && (
          <Button
            className="h-11 flex-1 rounded-full"
            onPress={() => item.conversationId && router.push(`/chat/${item.conversationId}`)}
          >
            <Icon as={MessageCircle} size={16} />
            <Text>{t('interests.openChat')}</Text>
          </Button>
        )}
      </View>
    </View>
  );
}

export default function InterestsScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = React.useState<TabKey>('received');
  const { data, error, reload } = useApi<Inboxes>('/interests');
  // Answered cards leave at once; the list from the API catches up after.
  const [answered, setAnswered] = React.useState<string[]>([]);
  const lists = data ?? { received: [], sent: [], accepted: [] };

  const respond = async (item: InterestItem, accept: boolean) => {
    setAnswered((a) => [...a, item.id]);
    await api(`/interests/${item.id}/${accept ? 'accept' : 'decline'}`, { method: 'POST' }).catch(() => setAnswered((a) => a.filter((x) => x !== item.id)));
    reload();
  };

  const items = lists[tab].filter((x) => tab !== 'received' || !answered.includes(x.id));
  const received = lists.received.filter((x) => !answered.includes(x.id)).length;
  return (
    <Screen>
      <Text variant="h2" className="pt-2">
        {t('interests.title')}
      </Text>
      <Segmented<TabKey>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'received', label: t('interests.received'), count: received },
          { value: 'sent', label: t('interests.sent') },
          { value: 'accepted', label: t('interests.accepted') },
        ]}
      />
      <View className="gap-3">
        {(data || error) && items.length === 0 && (
          <Animated.View entering={FadeIn} className="items-center rounded-xl border border-dashed border-border p-8">
            <Text variant="muted" className="text-center">
              {error === 'profile_not_live' ? t('interests.notLive') : error ? t('common.error') : t('interests.empty')}
            </Text>
          </Animated.View>
        )}
        {items.map((item) => (
          <Animated.View key={`${tab}-${item.id}`} entering={FadeIn.duration(220)} exiting={FadeOutLeft.duration(220)} layout={LinearTransition.springify().damping(18)}>
            <InterestCard item={item} kind={tab} onRespond={(a) => respond(item, a)} />
          </Animated.View>
        ))}
      </View>
    </Screen>
  );
}

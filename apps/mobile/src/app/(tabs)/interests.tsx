import { ProfileRow } from '@/components/profile-row';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { CONVERSATIONS, INTERESTS, profileById, type Interest } from '@/lib/mock';
import { router } from 'expo-router';
import { Clock, Heart, MessageCircle, Quote } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOutLeft, LinearTransition } from 'react-native-reanimated';

type TabKey = 'received' | 'sent' | 'accepted';

function InterestCard({ item, kind, onRespond }: { item: Interest; kind: TabKey; onRespond: (accept: boolean) => void }) {
  const { t } = useTranslation();
  const profile = profileById(item.profileId);
  if (!profile) return null;
  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-2">
      <ProfileRow profile={profile} subtitle={`${profile.profession} · ${item.when}`} />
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
            onPress={() => {
              const c = CONVERSATIONS.find((x) => x.profileId === profile.id);
              if (c) router.push(`/chat/${c.id}`);
            }}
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
  const [lists, setLists] = React.useState(INTERESTS);

  const respond = (item: Interest, accept: boolean) =>
    setLists((l) => ({
      ...l,
      received: l.received.filter((x) => x.id !== item.id),
      accepted: accept ? [...l.accepted, item] : l.accepted,
    }));

  const items = lists[tab];
  return (
    <Screen>
      <Text variant="h2" className="pt-2">
        {t('interests.title')}
      </Text>
      <Segmented<TabKey>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'received', label: t('interests.received'), count: lists.received.length },
          { value: 'sent', label: t('interests.sent') },
          { value: 'accepted', label: t('interests.accepted') },
        ]}
      />
      <View className="gap-3">
        {items.length === 0 && (
          <Animated.View entering={FadeIn} className="items-center rounded-xl border border-dashed border-border p-8">
            <Text variant="muted">{t('interests.empty')}</Text>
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

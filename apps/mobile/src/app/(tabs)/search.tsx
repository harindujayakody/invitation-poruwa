import { Chip } from '@/components/chip';
import { LockedPhoto } from '@/components/locked-photo';
import { PressableScale } from '@/components/pressable-scale';
import { ProfileRow } from '@/components/profile-row';
import { Screen } from '@/components/screen';
import { VerifiedBadges } from '@/components/verified-badges';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { PROFILES, type Profile } from '@/lib/mock';
import { cn } from '@/lib/utils';
import { router } from 'expo-router';
import { LayoutGrid, List, Search, SlidersHorizontal } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

const CHIPS = ['all', 'colombo', 'kandy', 'abroad', 'buddhist', 'hindu', 'christian', 'muslim'] as const;
type ChipKey = (typeof CHIPS)[number];

function matches(p: Profile, chip: ChipKey, q: string) {
  const query = q.trim().toLowerCase();
  if (query && ![p.name, p.profession, p.city].some((v) => v.toLowerCase().includes(query))) return false;
  if (chip === 'all') return true;
  if (chip === 'abroad') return !!p.abroad;
  if (chip === 'colombo' || chip === 'kandy') return p.city.toLowerCase() === chip;
  return p.religion.toLowerCase() === chip;
}

function GridCard({ profile }: { profile: Profile }) {
  return (
    <PressableScale
      onPress={() => router.push(`/profile/${profile.id}`)}
      accessibilityRole="button"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <LockedPhoto name={profile.name} tint={profile.tint} size="md" className="aspect-square w-full" />
      <View className="gap-1 p-3">
        <Text className="font-body-semibold" numberOfLines={1}>
          {profile.name}, {profile.age}
        </Text>
        <Text variant="muted" numberOfLines={1}>
          {profile.profession}
        </Text>
        <VerifiedBadges badges={profile.badges} compact />
      </View>
    </PressableScale>
  );
}

export default function SearchScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [query, setQuery] = React.useState('');
  const [chip, setChip] = React.useState<ChipKey>('all');
  const [view, setView] = React.useState<'grid' | 'list'>('grid');
  const results = PROFILES.filter((p) => matches(p, chip, query));
  const columns = width >= 1024 ? 3 : 2;

  return (
    <Screen>
      <View className="flex-row items-center justify-between pt-2">
        <Text variant="h2">{t('search.title')}</Text>
        <Pressable accessibilityRole="button" className="h-11 flex-row items-center gap-2 rounded-full border border-border bg-card px-4">
          <Icon as={SlidersHorizontal} size={20} />
          <Text className="text-sm font-body-semibold">{t('search.filters')}</Text>
        </Pressable>
      </View>

      <View className="justify-center">
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder={t('search.placeholder')}
          accessibilityLabel={t('search.placeholder')}
          className="h-12 rounded-full bg-card pl-11"
        />
        <View className="absolute left-4" pointerEvents="none">
          <Icon as={Search} size={20} className="text-muted-foreground" />
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerClassName="gap-2 px-5">
        {CHIPS.map((c) => (
          <Chip key={c} label={t(`search.chips.${c}`)} selected={chip === c} onPress={() => setChip(c)} />
        ))}
      </ScrollView>

      <View className="flex-row items-center justify-between">
        <Text variant="muted">{t('search.results', { count: results.length })}</Text>
        <View className="flex-row rounded-full bg-muted p-1">
          {(['grid', 'list'] as const).map((v) => (
            <Pressable
              key={v}
              onPress={() => setView(v)}
              accessibilityRole="button"
              accessibilityLabel={t(`search.${v}`)}
              accessibilityState={{ selected: view === v }}
              className={cn('h-11 w-11 items-center justify-center rounded-full', view === v && 'bg-card')}
            >
              <Icon as={v === 'grid' ? LayoutGrid : List} size={20} className={view === v ? 'text-primary' : 'text-muted-foreground'} />
            </Pressable>
          ))}
        </View>
      </View>

      {results.length === 0 ? (
        <View className="items-center gap-2 rounded-xl border border-dashed border-border p-8">
          <Icon as={Search} size={24} className="text-muted-foreground" />
          <Text variant="muted" className="text-center">
            {t('search.empty')}
          </Text>
        </View>
      ) : view === 'grid' ? (
        <View className="-mx-1.5 flex-row flex-wrap gap-y-3">
          {results.map((p) => (
            <Animated.View
              key={p.id}
              entering={FadeIn.duration(200)}
              layout={LinearTransition.springify().damping(18)}
              style={{ width: `${100 / columns}%` }}
              className="px-1.5"
            >
              <GridCard profile={p} />
            </Animated.View>
          ))}
        </View>
      ) : (
        <View className="gap-2">
          {results.map((p) => (
            <Animated.View key={p.id} entering={FadeIn.duration(200)} layout={LinearTransition.springify().damping(18)}>
              <ProfileRow profile={p} className="border border-border" />
            </Animated.View>
          ))}
        </View>
      )}
    </Screen>
  );
}

import { Chip } from '@/components/chip';
import { LockedPhoto } from '@/components/locked-photo';
import { PressableScale } from '@/components/pressable-scale';
import { ProfileRow } from '@/components/profile-row';
import { Screen } from '@/components/screen';
import { VerifiedBadges } from '@/components/verified-badges';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { api, ApiError } from '@/lib/api';
import type { Profile } from '@/lib/mock';
import { toCard, toQuery, useApi, type Billing, type Filters, type PublicProfile, type SavedSearch } from '@/lib/people';
import { cn } from '@/lib/utils';
import { ADVANCED_FILTERS, MARITAL_STATUSES, MOTHER_TONGUES, RELIGIONS } from '@suba/shared';
import { router } from 'expo-router';
import { Bookmark, Crown, LayoutGrid, List, Search, SlidersHorizontal, X } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';

type Page = { results: PublicProfile[]; nextOffset: number | null };

// One-tap filters above the results; each sets one field of the full filters.
const QUICK: { key: string; set: Filters }[] = [
  { key: 'colombo', set: { city: 'Colombo' } },
  { key: 'kandy', set: { city: 'Kandy' } },
  { key: 'abroad', set: { abroad: 'yes' } },
  { key: 'buddhist', set: { religion: ['buddhist'] } },
  { key: 'hindu', set: { religion: ['hindu'] } },
  { key: 'christian', set: { religion: ['christian'] } },
  { key: 'muslim', set: { religion: ['muslim'] } },
];
const quickOn = (f: Filters, set: Filters) => Object.entries(set).every(([k, v]) => JSON.stringify(f[k as keyof Filters]) === JSON.stringify(v));
const isEmpty = (f: Filters) => toQuery(f) === '';

function toggle<T extends string>(list: T[] | undefined, v: T) {
  const next = list?.includes(v) ? list.filter((x) => x !== v) : [...(list ?? []), v];
  return next.length ? next : undefined;
}

function GridCard({ profile }: { profile: Profile }) {
  return (
    <PressableScale onPress={() => router.push(`/profile/${profile.id}`)} accessibilityRole="button" className="overflow-hidden rounded-xl border border-border bg-card">
      <LockedPhoto name={profile.name} tint={profile.tint} size="md" className="aspect-square w-full" />
      <View className="gap-1 p-3">
        <Text className="font-body-semibold" numberOfLines={1}>
          {profile.name}, {profile.age}
        </Text>
        <Text variant="muted" numberOfLines={1}>
          {profile.profession || profile.city}
        </Text>
        <VerifiedBadges badges={profile.badges} compact />
      </View>
    </PressableScale>
  );
}

// Marks a filter that needs Gold, for members on the free plan.
function GoldTag() {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-1 rounded-full bg-secondary px-2 py-0.5">
      <Icon as={Crown} size={12} className="text-primary" />
      <Text className="text-[11px] font-body-semibold text-primary">{t('plans.tag')}</Text>
    </View>
  );
}

function FilterPanel({ filters, onChange, onSaved, paid }: { filters: Filters; onChange: (f: Filters) => void; onSaved: () => void; paid: boolean }) {
  const { t } = useTranslation();
  const [name, setName] = React.useState('');
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const age = (k: 'ageMin' | 'ageMax') => (v: string) => onChange({ ...filters, [k]: /^\d{2}$/.test(v) ? Number(v) : undefined });

  const save = async () => {
    if (!name.trim()) return setSaveError('name');
    try {
      await api('/people/searches', { method: 'POST', body: { name, filters } });
      setName('');
      setSaveError(null);
      onSaved();
    } catch (e) {
      setSaveError(e instanceof ApiError ? e.code : 'generic');
    }
  };

  return (
    <Animated.View entering={FadeInDown.duration(200)} className="gap-4 rounded-xl border border-border bg-card p-4">
      <View className="flex-row gap-3">
        <View className="flex-1 gap-2">
          <Text variant="label">{t('search.ageMin')}</Text>
          <Input defaultValue={filters.ageMin?.toString()} onChangeText={age('ageMin')} keyboardType="number-pad" maxLength={2} placeholder="18" accessibilityLabel={t('search.ageMin')} className="h-12 rounded-full" />
        </View>
        <View className="flex-1 gap-2">
          <Text variant="label">{t('search.ageMax')}</Text>
          <Input defaultValue={filters.ageMax?.toString()} onChangeText={age('ageMax')} keyboardType="number-pad" maxLength={2} placeholder="60" accessibilityLabel={t('search.ageMax')} className="h-12 rounded-full" />
        </View>
      </View>
      <View className="gap-2">
        <Text variant="label">{t('setup.religion')}</Text>
        <View className="flex-row flex-wrap gap-2">
          {RELIGIONS.map((r) => (
            <Chip key={r} label={t(`setup.religions.${r}`)} selected={!!filters.religion?.includes(r)} onPress={() => onChange({ ...filters, religion: toggle(filters.religion, r) })} />
          ))}
        </View>
      </View>
      <View className="gap-2">
        <View className="flex-row items-center gap-2">
          <Text variant="label">{t('setup.motherTongue')}</Text>
          {!paid && <GoldTag />}
        </View>
        <View className="flex-row flex-wrap gap-2">
          {MOTHER_TONGUES.map((m) => (
            <Chip key={m} label={t(`setup.tongues.${m}`)} selected={!!filters.motherTongue?.includes(m)} onPress={() => onChange({ ...filters, motherTongue: toggle(filters.motherTongue, m) })} />
          ))}
        </View>
      </View>
      <View className="gap-2">
        <View className="flex-row items-center gap-2">
          <Text variant="label">{t('setup.maritalStatus')}</Text>
          {!paid && <GoldTag />}
        </View>
        <View className="flex-row flex-wrap gap-2">
          {MARITAL_STATUSES.map((m) => (
            <Chip key={m} label={t(`setup.marital.${m}`)} selected={!!filters.maritalStatus?.includes(m)} onPress={() => onChange({ ...filters, maritalStatus: toggle(filters.maritalStatus, m) })} />
          ))}
        </View>
      </View>
      <View className="gap-2">
        <Text variant="label">{t('search.saveTitle')}</Text>
        <View className="flex-row gap-2">
          <Input value={name} onChangeText={setName} maxLength={40} placeholder={t('search.saveName')} accessibilityLabel={t('search.saveName')} className="h-12 flex-1 rounded-full" />
          <Button variant="secondary" className="h-12 rounded-full" onPress={save}>
            <Icon as={Bookmark} size={16} />
            <Text>{t('search.save')}</Text>
          </Button>
        </View>
        {saveError && <Text className="text-sm text-destructive">{t(`search.saveFailed.${saveError}`, { defaultValue: t('search.saveFailed.generic') })}</Text>}
      </View>
    </Animated.View>
  );
}

export default function SearchScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [filters, setFilters] = React.useState<Filters>({});
  const [query, setQuery] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState<'grid' | 'list'>('grid');
  // Pages loaded with Show more, kept only while the search they belong to is unchanged.
  const [more_, setMore] = React.useState<{ key: string; results: PublicProfile[]; nextOffset: number | null } | null>(null);
  const columns = width >= 1024 ? 3 : 2;

  // Wait for a pause in typing before searching by text.
  React.useEffect(() => {
    const id = setTimeout(() => setFilters((f) => ({ ...f, q: query.trim() || undefined })), 300);
    return () => clearTimeout(id);
  }, [query]);

  const key = toQuery(filters);
  const extra = more_?.key === key ? more_ : null;
  const { data, error } = useApi<Page>(`/people/search${key}`);
  const saved = useApi<SavedSearch[]>('/people/searches');
  const billing = useApi<Billing>('/billing/me');
  const paid = !!billing.data?.features.includes('advanced_filters');
  const results = [...(data?.results ?? []), ...(extra?.results ?? [])].map((p) => toCard(p, t));
  const nextOffset = extra ? extra.nextOffset : data?.nextOffset;

  const more = async () => {
    if (nextOffset == null) return;
    const page = await api<Page>(`/people/search${toQuery({ ...filters, offset: nextOffset })}`).catch(() => null);
    if (page) setMore({ key, results: [...(extra?.results ?? []), ...page.results], nextOffset: page.nextOffset });
  };

  const removeSaved = async (id: string) => {
    await api(`/people/searches/${id}`, { method: 'DELETE' }).catch(() => undefined);
    saved.reload();
  };

  if (error === 'profile_not_live') {
    return (
      <Screen>
        <Text variant="h2" className="pt-2">
          {t('search.title')}
        </Text>
        <View className="items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-card p-6">
          <Icon as={Search} size={24} className="text-primary" />
          <Text className="text-center">{t('search.notLive')}</Text>
          <Button className="h-12 rounded-full px-6" onPress={() => router.navigate('/profile')}>
            <Text>{t('search.goToProfile')}</Text>
          </Button>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <View className="flex-row items-center justify-between pt-2">
        <Text variant="h2">{t('search.title')}</Text>
        <Pressable
          onPress={() => setOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          className={cn('h-11 flex-row items-center gap-2 rounded-full border px-4', open ? 'border-primary bg-secondary' : 'border-border bg-card')}
        >
          <Icon as={SlidersHorizontal} size={20} />
          <Text className="text-sm font-body-semibold">{t('search.filters')}</Text>
        </Pressable>
      </View>

      <View className="justify-center">
        <Input value={query} onChangeText={setQuery} placeholder={t('search.placeholder')} accessibilityLabel={t('search.placeholder')} className="h-12 rounded-full bg-card pl-11" />
        <View className="absolute left-4" pointerEvents="none">
          <Icon as={Search} size={20} className="text-muted-foreground" />
        </View>
      </View>

      {!!saved.data?.length && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerClassName="gap-2 px-5">
          {saved.data.map((s) => (
            <View key={s.id} className="h-11 flex-row items-center rounded-full border border-primary/30 bg-secondary pl-4">
              <Pressable onPress={() => setFilters(s.filters)} accessibilityRole="button" accessibilityLabel={t('search.runSaved', { name: s.name })} className="h-11 flex-row items-center gap-1.5">
                <Icon as={Bookmark} size={16} className="text-primary" />
                <Text className="text-sm font-body-medium">{s.name}</Text>
              </Pressable>
              <Pressable onPress={() => removeSaved(s.id)} accessibilityRole="button" accessibilityLabel={t('search.deleteSaved', { name: s.name })} className="h-11 w-11 items-center justify-center">
                <Icon as={X} size={16} className="text-muted-foreground" />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerClassName="gap-2 px-5">
        <Chip label={t('search.chips.all')} selected={isEmpty({ ...filters, q: undefined })} onPress={() => setFilters({ q: filters.q })} />
        {QUICK.map((c) => (
          <Chip
            key={c.key}
            label={t(`search.chips.${c.key}`)}
            selected={quickOn(filters, c.set)}
            onPress={() => setFilters(quickOn(filters, c.set) ? { ...filters, ...Object.fromEntries(Object.keys(c.set).map((k) => [k, undefined])) } : { ...filters, ...c.set })}
          />
        ))}
      </ScrollView>

      {open && <FilterPanel filters={filters} onChange={setFilters} onSaved={saved.reload} paid={paid} />}

      <View className="flex-row items-center justify-between">
        <Text variant="muted">{data && !error ? t('search.results', { count: results.length, more: nextOffset != null ? '+' : '' }) : ' '}</Text>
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

      {error === 'plan_required' ? (
        <View className="items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-card p-6">
          <Icon as={Crown} size={24} className="text-primary" />
          <Text className="text-center">{t('plans.filterLocked')}</Text>
          <View className="flex-row flex-wrap justify-center gap-2">
            <Button className="h-12 rounded-full px-6" onPress={() => router.push('/plans')}>
              <Text>{t('plans.seePlans')}</Text>
            </Button>
            <Button variant="outline" className="h-12 rounded-full px-6" onPress={() => setFilters({ ...filters, ...Object.fromEntries(ADVANCED_FILTERS.map((k) => [k, undefined])) })}>
              <Text>{t('plans.clearLocked')}</Text>
            </Button>
          </View>
        </View>
      ) : error ? (
        <Text variant="muted">{t('search.failed')}</Text>
      ) : data && results.length === 0 ? (
        <View className="items-center gap-2 rounded-xl border border-dashed border-border p-8">
          <Icon as={Search} size={24} className="text-muted-foreground" />
          <Text variant="muted" className="text-center">
            {t('search.empty')}
          </Text>
        </View>
      ) : view === 'grid' ? (
        <View className="-mx-1.5 flex-row flex-wrap gap-y-3">
          {results.map((p) => (
            <Animated.View key={p.id} entering={FadeIn.duration(200)} layout={LinearTransition.springify().damping(18)} style={{ width: `${100 / columns}%` }} className="px-1.5">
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

      {nextOffset != null && (
        <Button variant="outline" className="h-12 self-center rounded-full px-6" onPress={more}>
          <Text>{t('search.more')}</Text>
        </Button>
      )}
    </Screen>
  );
}

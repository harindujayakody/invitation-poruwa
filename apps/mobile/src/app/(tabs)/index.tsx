import { Chip } from '@/components/chip';
import { LockedPhoto } from '@/components/locked-photo';
import { PressableScale } from '@/components/pressable-scale';
import { ProfileRow } from '@/components/profile-row';
import { MenuButton } from '@/components/mobile-menu';
import { Screen } from '@/components/screen';
import { VerifiedBadges } from '@/components/verified-badges';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { AdTag } from '@/components/ad-tag';
import { Segmented } from '@/components/segmented';
import { api, ApiError } from '@/lib/api';
import { authClient } from '@/lib/auth';
import { useMyProfile } from '@/lib/profile';
import type { Profile } from '@/lib/mock';
import { toCard, toQuery, useApi, type Filters, type PublicProfile, type SavedSearch } from '@/lib/people';
import { cn } from '@/lib/utils';
import { CASTES, MARITAL_STATUSES, MOTHER_TONGUES, RELIGIONS } from '@suba/shared';
import { router } from 'expo-router';
import { Bookmark, LayoutGrid, List, LockKeyhole, Search, SlidersHorizontal, X } from 'lucide-react-native';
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
      <AdTag profile={profile} className="absolute left-2 top-2" />
    </PressableScale>
  );
}

function FilterPanel({ filters, onChange, onSaved, signedIn }: { filters: Filters; onChange: (f: Filters) => void; onSaved: () => void; signedIn: boolean }) {
  const { t } = useTranslation();
  const [name, setName] = React.useState('');
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const age = (k: 'ageMin' | 'ageMax') => (v: string) => onChange({ ...filters, [k]: /^\d{2}$/.test(v) ? Number(v) : undefined });

  const save = async () => {
    if (!name.trim()) return setSaveError('name');
    try {
      await api('/searches', { method: 'POST', body: { name, filters } });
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
        </View>
        <View className="flex-row flex-wrap gap-2">
          {MARITAL_STATUSES.map((m) => (
            <Chip key={m} label={t(`setup.marital.${m}`)} selected={!!filters.maritalStatus?.includes(m)} onPress={() => onChange({ ...filters, maritalStatus: toggle(filters.maritalStatus, m) })} />
          ))}
        </View>
      </View>
      <View className="gap-2">
        <Text variant="label">{t('setup.caste')}</Text>
        <View className="flex-row flex-wrap gap-2">
          {CASTES.map((c) => (
            <Chip key={c} label={t(`setup.castes.${c}`)} selected={!!filters.caste?.includes(c)} onPress={() => onChange({ ...filters, caste: toggle(filters.caste, c) })} />
          ))}
        </View>
        <Text variant="muted">{t('search.casteHint')}</Text>
      </View>
      {signedIn && (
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
      )}
    </Animated.View>
  );
}

export default function BrowseScreen() {
  const { t } = useTranslation();
  const { data: session } = authClient.useSession();
  const my = useMyProfile(!!session);
  const { width } = useWindowDimensions();
  const [picked, setFilters] = React.useState<Filters>({});
  // Until one is picked, members see the other gender's ads; guests start with brides.
  const filters: Filters = { ...picked, gender: picked.gender ?? (my.data?.profile?.gender === 'woman' ? 'man' : 'woman') };
  const [query, setQuery] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState<'grid' | 'list'>('grid');
  // Pages loaded with Show more, kept only while the search they belong to is unchanged.
  const [more_, setMore] = React.useState<{ key: string; results: PublicProfile[]; nextOffset: number | null } | null>(null);
  // Window width includes the 240 px sidebar on desktop.
  const columns = width >= 1280 ? 4 : width >= 1024 ? 3 : 2;

  // Wait for a pause in typing before searching by text.
  React.useEffect(() => {
    const id = setTimeout(() => setFilters((f) => ({ ...f, q: query.trim() || undefined })), 300);
    return () => clearTimeout(id);
  }, [query]);

  const key = toQuery(filters);
  const extra = more_?.key === key ? more_ : null;
  const { data, error } = useApi<Page>(`/ads${key}`);
  const saved = useApi<SavedSearch[]>(session ? '/searches' : null);
  const picks = useApi<PublicProfile[]>(session ? '/suggestions' : null);
  const suggested = (picks.data ?? []).map((p) => toCard(p, t));
  const results = [...(data?.results ?? []), ...(extra?.results ?? [])].map((p) => toCard(p, t));
  const nextOffset = extra ? extra.nextOffset : data?.nextOffset;

  const more = async () => {
    if (nextOffset == null) return;
    const page = await api<Page>(`/ads${toQuery({ ...filters, offset: nextOffset })}`).catch(() => null);
    if (page) setMore({ key, results: [...(extra?.results ?? []), ...page.results], nextOffset: page.nextOffset });
  };

  const removeSaved = async (id: string) => {
    await api(`/searches/${id}`, { method: 'DELETE' }).catch(() => undefined);
    saved.reload();
  };

  return (
    // Browse is a board of cards, so it gets more width than the reading pages.
    <Screen className="max-w-6xl">
      <View className="flex-row items-center gap-1 pt-2">
        <MenuButton />
        <Text variant="h2" className="flex-1">
          {t('ads.title')}
        </Text>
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

      <Segmented<'woman' | 'man'>
        value={filters.gender ?? 'woman'}
        onChange={(g) => setFilters((f) => ({ ...f, gender: g }))}
        options={[
          { value: 'woman', label: t('ads.female') },
          { value: 'man', label: t('ads.male') },
        ]}
      />

      {!session && (
        <Pressable onPress={() => router.push('/sign-in')} accessibilityRole="button" className="flex-row items-center gap-3 rounded-xl border border-primary/30 bg-secondary p-4 active:opacity-80">
          <Icon as={LockKeyhole} size={20} className="text-primary" />
          <Text className="flex-1 text-sm">{t('ads.guestHint')}</Text>
          <Text className="text-sm font-body-semibold text-primary">{t('ads.signIn')}</Text>
        </Pressable>
      )}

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
        <Chip label={t('search.chips.all')} selected={isEmpty({ ...filters, q: undefined, gender: undefined })} onPress={() => setFilters({ q: filters.q, gender: filters.gender })} />
        {QUICK.map((c) => (
          <Chip
            key={c.key}
            label={t(`search.chips.${c.key}`)}
            selected={quickOn(filters, c.set)}
            onPress={() => setFilters(quickOn(filters, c.set) ? { ...filters, ...Object.fromEntries(Object.keys(c.set).map((k) => [k, undefined])) } : { ...filters, ...c.set })}
          />
        ))}
      </ScrollView>

      {suggested.length > 0 && (
        <View className="gap-2">
          <Text variant="label">{t('ads.suggested')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerClassName="gap-3 px-5">
            {suggested.map((p) => (
              <View key={p.id} className="w-40">
                <GridCard profile={p} />
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {open && <FilterPanel filters={filters} onChange={setFilters} onSaved={saved.reload} signedIn={!!session} />}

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

      {error ? (
        <Text variant="muted">{t('search.failed')}</Text>
      ) : !data ? (
        <View className="-mx-1.5 flex-row flex-wrap gap-y-3">
          {Array.from({ length: columns * 2 }, (_, i) => (
            <View key={i} style={{ width: `${100 / columns}%` }} className="gap-2 px-1.5">
              <Skeleton className="aspect-square w-full" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </View>
          ))}
        </View>
      ) : results.length === 0 ? (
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

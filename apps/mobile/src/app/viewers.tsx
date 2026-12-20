import { ProfileRow } from '@/components/profile-row';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { shortTime, toCard, useApi, type PublicProfile } from '@/lib/people';
import { router } from 'expo-router';
import { ArrowLeft, Crown, Eye } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

type Viewers = { count: number; locked: boolean; viewers: (PublicProfile & { viewedAt: string })[] };

export default function ViewersScreen() {
  const { t, i18n } = useTranslation();
  const { data, error } = useApi<Viewers>('/people/viewers');
  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-2 pt-2">
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          className="h-11 w-11 items-center justify-center rounded-full active:bg-muted"
        >
          <Icon as={ArrowLeft} size={22} />
        </Pressable>
        <Text variant="h2" className="flex-1">
          {t('viewers.title')}
        </Text>
      </View>
      {error && <Text variant="muted">{error === 'profile_not_live' ? t('search.notLive') : t('common.error')}</Text>}
      {data && (
        <View className="flex-row items-center gap-3 rounded-xl border border-border bg-card p-4">
          <View className="h-11 w-11 items-center justify-center rounded-full bg-secondary">
            <Icon as={Eye} size={20} className="text-primary" />
          </View>
          <Text className="flex-1">{data.count ? t('viewers.count', { count: data.count }) : t('viewers.empty')}</Text>
        </View>
      )}
      {data?.locked && data.count > 0 && (
        <View className="items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-card p-6">
          <Icon as={Crown} size={24} className="text-primary" />
          <Text className="text-center">{t('viewers.locked')}</Text>
          <Button className="h-12 rounded-full px-6" onPress={() => router.push('/plans')}>
            <Text>{t('plans.seePlans')}</Text>
          </Button>
        </View>
      )}
      <View className="gap-2">
        {data?.viewers.map((v) => {
          const p = toCard(v, t);
          return <ProfileRow key={v.id} profile={p} subtitle={[p.profession || p.city, shortTime(v.viewedAt, i18n.language)].join(' · ')} className="border border-border" />;
        })}
      </View>
    </Screen>
  );
}

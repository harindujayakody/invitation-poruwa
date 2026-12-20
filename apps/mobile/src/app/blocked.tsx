import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api } from '@/lib/api';
import { useApi } from '@/lib/people';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

type Blocked = { profileId: string; displayName: string };

export default function BlockedScreen() {
  const { t } = useTranslation();
  const { data, error, reload } = useApi<Blocked[]>('/blocks');
  const unblock = (id: string) => api(`/blocks/${id}`, { method: 'DELETE' }).finally(reload);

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
          {t('blocked.title')}
        </Text>
      </View>
      <Text variant="muted">{t('blocked.hint')}</Text>
      {error && <Text variant="muted">{t('common.error')}</Text>}
      {data?.length === 0 && <Text variant="muted">{t('blocked.empty')}</Text>}
      <View className="gap-2">
        {data?.map((b) => (
          <View key={b.profileId} className="min-h-16 flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
            <Text className="flex-1 font-body-medium">{b.displayName}</Text>
            <Button variant="outline" size="sm" className="rounded-full" onPress={() => unblock(b.profileId)}>
              <Text>{t('blocked.unblock')}</Text>
            </Button>
          </View>
        ))}
      </View>
    </Screen>
  );
}

import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { api, ApiError } from '@/lib/api';
import { ageFrom, type MyProfile } from '@/lib/profile';
import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, BadgeCheck, IdCard } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

type Item = MyProfile & { userId: string | null; kyc: 'passed' | 'failed' | null; updatedAt: string };

const leave = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

function Review({ item, onDone }: { item: Item; onDone: () => void }) {
  const { t } = useTranslation();
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);

  const decide = (decision: 'approve' | 'reject') => async () => {
    if (decision === 'reject' && reason.trim().length < 3) return setFailed('reason');
    setBusy(true);
    setFailed(null);
    try {
      await api(`/moderation/${item.id}/${decision}`, { method: 'POST', body: decision === 'reject' ? { reason } : undefined });
      onDone();
    } catch (e) {
      setFailed(e instanceof ApiError ? e.code : 'generic');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-5">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-0.5">
          <Text variant="h3">{item.displayName}</Text>
          <Text variant="muted">
            {t(`setup.genders.${item.gender}`)} · {t('common.years', { count: ageFrom(item.birthDate) })} · {item.city}
            {item.abroadCountry ? ` · ${item.abroadCountry}` : ''}
          </Text>
        </View>
        <View className={item.kyc === 'passed' ? 'flex-row items-center gap-1 rounded-full bg-gold-soft px-2.5 py-1' : 'flex-row items-center gap-1 rounded-full bg-muted px-2.5 py-1'}>
          <Icon as={item.kyc === 'passed' ? BadgeCheck : IdCard} size={16} className={item.kyc === 'passed' ? 'text-gold' : 'text-muted-foreground'} />
          <Text className={item.kyc === 'passed' ? 'text-xs font-body-medium text-gold' : 'text-xs font-body-medium text-muted-foreground'}>
            {t(`moderation.kyc.${item.kyc ?? 'none'}`)}
          </Text>
        </View>
      </View>

      <Text className="text-sm">
        {t(`setup.religions.${item.religion}`)} · {t(`setup.tongues.${item.motherTongue}`)} · {t(`setup.marital.${item.maritalStatus}`)}
        {item.education ? ` · ${item.education}` : ''}
        {item.profession ? ` · ${item.profession}` : ''}
        {item.heightCm ? ` · ${item.heightCm} cm` : ''}
      </Text>
      {item.about && <Text className="text-sm">{item.about}</Text>}
      {item.prompts.map((p) => (
        <View key={p.prompt} className="gap-0.5 rounded-lg bg-muted px-3 py-2">
          <Text variant="muted">{t(`setup.prompts.${p.prompt}`)}</Text>
          <Text className="text-sm">{p.answer}</Text>
        </View>
      ))}
      {item.createdBy !== item.userId && <Text variant="muted">{t('moderation.familyMade')}</Text>}

      <Input value={reason} onChangeText={setReason} placeholder={t('moderation.reasonPlaceholder')} accessibilityLabel={t('moderation.reason')} className="h-12 rounded-full" />
      {failed && <Text className="text-sm text-destructive">{t(`moderation.failed.${failed}`, { defaultValue: t('moderation.failed.generic') })}</Text>}
      <View className="flex-row gap-2">
        <Button variant="outline" className="h-12 flex-1 rounded-full" disabled={busy} onPress={decide('reject')}>
          <Text>{t('moderation.reject')}</Text>
        </Button>
        <Button className="h-12 flex-1 rounded-full" disabled={busy || item.kyc !== 'passed'} onPress={decide('approve')}>
          <Text>{t('moderation.approve')}</Text>
        </Button>
      </View>
    </View>
  );
}

// The review queue for moderators and admins. The API refuses everyone else.
export default function Moderation() {
  const { t } = useTranslation();
  const [items, setItems] = React.useState<Item[] | null>(null);
  const [error, setError] = React.useState(false);
  const load = React.useCallback(() => {
    api<Item[]>('/moderation/queue')
      .then((d) => {
        setItems(d);
        setError(false);
      })
      .catch(() => setError(true));
  }, []);
  useFocusEffect(load);

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-2 pt-2">
        <Pressable onPress={leave} accessibilityRole="button" accessibilityLabel={t('common.back')} className="h-11 w-11 items-center justify-center rounded-full active:bg-muted">
          <Icon as={ArrowLeft} size={22} />
        </Pressable>
        <Text variant="h2" className="flex-1">
          {t('moderation.title')}
        </Text>
      </View>
      <Text variant="muted">{t('moderation.intro')}</Text>
      {error && <Text variant="muted">{t('moderation.loadFailed')}</Text>}
      {items?.length === 0 && <Text variant="muted">{t('moderation.empty')}</Text>}
      {items?.map((item) => <Review key={item.id} item={item} onDone={load} />)}
    </Screen>
  );
}

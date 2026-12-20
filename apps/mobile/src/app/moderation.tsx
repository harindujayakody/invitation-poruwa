import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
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

type Report = {
  id: string;
  reason: string;
  details: string | null;
  reporter: string | null;
  profile: { id: string; displayName: string; status: string; city: string; about: string | null };
  openReports: number;
};

function ReportCard({ item, onDone }: { item: Report; onDone: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  const decide = (action: 'dismiss' | 'suspend') => async () => {
    setBusy(true);
    setFailed(null);
    try {
      await api(`/moderation/reports/${item.id}/${action}`, { method: 'POST' });
      onDone();
    } catch (e) {
      setFailed(e instanceof ApiError ? e.code : 'generic');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-5">
      <View className="gap-0.5">
        <Text variant="h3">{item.profile.displayName}</Text>
        <Text variant="muted">
          {item.profile.city} · {t(`setup.status.${item.profile.status}`)} · {t('moderation.openReports', { count: item.openReports })}
        </Text>
      </View>
      <View className="gap-1 rounded-lg bg-destructive/10 p-3">
        <Text className="font-body-medium text-destructive">{t(`report.reasons.${item.reason}`)}</Text>
        {item.details && <Text className="text-sm">{item.details}</Text>}
        {item.reporter && <Text variant="muted">{t('moderation.reportedBy', { name: item.reporter })}</Text>}
      </View>
      {item.profile.about && <Text className="text-sm">{item.profile.about}</Text>}
      {failed && <Text className="text-sm text-destructive">{t(`moderation.failed.${failed}`, { defaultValue: t('moderation.failed.generic') })}</Text>}
      <View className="flex-row gap-2">
        <Button variant="outline" className="h-12 flex-1 rounded-full" disabled={busy} onPress={decide('dismiss')}>
          <Text>{t('moderation.dismiss')}</Text>
        </Button>
        <Button variant="destructive" className="h-12 flex-1 rounded-full" disabled={busy} onPress={decide('suspend')}>
          <Text>{t('moderation.suspend')}</Text>
        </Button>
      </View>
    </View>
  );
}

// The review queue and open reports for moderators and admins. The API refuses everyone else.
export default function Moderation() {
  const { t } = useTranslation();
  const [tab, setTab] = React.useState<'profiles' | 'reports'>('profiles');
  const [items, setItems] = React.useState<Item[] | null>(null);
  const [reports, setReports] = React.useState<Report[] | null>(null);
  const [error, setError] = React.useState(false);
  const load = React.useCallback(() => {
    Promise.all([api<Item[]>('/moderation/queue'), api<Report[]>('/moderation/reports')])
      .then(([q, r]) => {
        setItems(q);
        setReports(r);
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
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'profiles', label: t('moderation.profiles'), count: items?.length },
          { value: 'reports', label: t('moderation.reports'), count: reports?.length },
        ]}
      />
      {error && <Text variant="muted">{t('moderation.loadFailed')}</Text>}
      {tab === 'profiles' ? (
        <>
          <Text variant="muted">{t('moderation.intro')}</Text>
          {items?.length === 0 && <Text variant="muted">{t('moderation.empty')}</Text>}
          {items?.map((item) => <Review key={item.id} item={item} onDone={load} />)}
        </>
      ) : (
        <>
          {reports?.length === 0 && <Text variant="muted">{t('moderation.reportsEmpty')}</Text>}
          {reports?.map((item) => <ReportCard key={item.id} item={item} onDone={load} />)}
        </>
      )}
    </Screen>
  );
}

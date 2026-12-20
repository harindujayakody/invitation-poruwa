import { Chip } from '@/components/chip';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { REPORT_REASONS } from '@suba/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, ShieldCheck, X } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

type Reason = (typeof REPORT_REASONS)[number];

// Report a member to the moderators, and block them by default.
export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const [reason, setReason] = React.useState<Reason | null>(null);
  const [details, setDetails] = React.useState('');
  const [block, setBlock] = React.useState(true);
  const [state, setState] = React.useState<'form' | 'sending' | 'done' | 'failed'>('form');

  const send = async () => {
    if (!reason) return;
    setState('sending');
    try {
      await api('/reports', { method: 'POST', body: { profileId: id, reason, details: details.trim() || undefined, block } });
      setState('done');
    } catch {
      setState('failed');
    }
  };
  // A blocked member's profile and chat no longer open, so go home rather than back to them.
  const close = () => (state === 'done' && block ? router.dismissTo('/') : router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-2 pt-2">
        <Text variant="h2" className="flex-1">
          {t('report.title')}
        </Text>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t('common.back')} className="h-11 w-11 items-center justify-center rounded-full active:bg-muted">
          <Icon as={X} size={22} />
        </Pressable>
      </View>

      {state === 'done' ? (
        <View className="items-center gap-4 rounded-xl border border-border bg-card p-8">
          <View className="h-14 w-14 items-center justify-center rounded-full bg-success-soft">
            <Icon as={ShieldCheck} size={28} className="text-success" />
          </View>
          <Text className="text-center">{t('report.done')}</Text>
          <Button className="h-12 w-full rounded-full" onPress={close}>
            <Text>{t('report.close')}</Text>
          </Button>
        </View>
      ) : (
        <>
          <Text variant="muted">{t('report.intro')}</Text>
          <View className="gap-2">
            <Text variant="label">{t('report.reason')}</Text>
            <View className="flex-row flex-wrap gap-2">
              {REPORT_REASONS.map((r) => (
                <Chip key={r} label={t(`report.reasons.${r}`)} selected={reason === r} onPress={() => setReason(r)} />
              ))}
            </View>
          </View>
          <View className="gap-2">
            <Text variant="label">{t('report.details')}</Text>
            <Input
              value={details}
              onChangeText={setDetails}
              accessibilityLabel={t('report.details')}
              multiline
              maxLength={1000}
              className="min-h-28 rounded-2xl py-3"
              textAlignVertical="top"
            />
          </View>
          <Pressable
            onPress={() => setBlock((b) => !b)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: block }}
            className="flex-row items-center gap-3 rounded-xl border border-border bg-card p-4 active:bg-muted"
          >
            <View className={cn('h-6 w-6 items-center justify-center rounded-md border-2', block ? 'border-primary bg-primary' : 'border-border')}>
              {block && <Icon as={Check} size={16} className="text-primary-foreground" />}
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="font-body-medium">{t('report.block')}</Text>
              <Text variant="muted">{t('report.blockHint')}</Text>
            </View>
          </Pressable>
          {state === 'failed' && <Text className="text-sm text-destructive">{t('common.error')}</Text>}
          <Button size="lg" className="h-14 rounded-full" disabled={!reason || state === 'sending'} onPress={send}>
            <Text className="text-base">{t('report.send')}</Text>
          </Button>
        </>
      )}
    </Screen>
  );
}

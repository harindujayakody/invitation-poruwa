import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { track } from '@/lib/analytics';
import { api, ApiError } from '@/lib/api';
import { useApi, type Billing } from '@/lib/people';
import { cn } from '@/lib/utils';
import { CHATS_PER_DAY, WEB_PRICES_LKR, type PaidPlan, type Plan } from '@suba/shared';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Crown, ShieldCheck } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, View } from 'react-native';

const lkr = (n: number) => n.toLocaleString('en-LK');

// Sends the browser to PayHere's checkout page with the fields the API signed.
function postToPayHere(url: string, fields: Record<string, string>) {
  const doc = (globalThis as unknown as { document: Document }).document;
  const form = doc.createElement('form');
  form.method = 'POST';
  form.action = url;
  for (const [name, value] of Object.entries(fields)) {
    const input = doc.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  doc.body.appendChild(form);
  form.submit();
}

// What each plan gives, in the order shown.
const FEATURES: Record<Plan, string[]> = {
  free: ['browse', 'emails', 'chats', 'share'],
  standard: ['chats', 'post', 'share'],
  premium: ['unlimited', 'post', 'featured'],
};

function PlanCard({ plan, current, selected, onSelect }: { plan: Plan; current: boolean; selected: boolean; onSelect?: () => void }) {
  const { t } = useTranslation();
  const price = plan === 'free' ? null : WEB_PRICES_LKR[plan];
  return (
    <Pressable
      onPress={onSelect}
      disabled={!onSelect}
      accessibilityRole={onSelect ? 'radio' : undefined}
      accessibilityState={{ selected }}
      className={cn('gap-3 rounded-xl border bg-card p-5', selected ? 'border-primary' : 'border-border')}
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          {plan !== 'free' && <Icon as={Crown} size={20} className="text-primary" />}
          <Text variant="h3">{t(`plans.names.${plan}`)}</Text>
        </View>
        {current && (
          <View className="rounded-full bg-secondary px-3 py-1">
            <Text className="text-xs font-body-semibold text-primary">{t('plans.current')}</Text>
          </View>
        )}
      </View>
      {price !== null && (
        <View className="flex-row items-baseline gap-1.5">
          <Text className="text-2xl font-heading-bold">{t('plans.price', { price: lkr(price) })}</Text>
          <Text variant="muted">{t('plans.perMonth')}</Text>
        </View>
      )}
      <View className="gap-2">
        {FEATURES[plan].map((f) => (
          <View key={f} className="flex-row items-start gap-2">
            <Icon as={Check} size={16} className="mt-0.5 text-primary" />
            <Text className="flex-1 text-sm">{t(`plans.features.${f}`, { count: CHATS_PER_DAY[plan] })}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

export default function PlansScreen() {
  const { t, i18n } = useTranslation();
  const { paid } = useLocalSearchParams<{ paid?: string }>();
  const { data, reload } = useApi<Billing>('/billing/me');
  const [choice, setChoice] = React.useState<PaidPlan>('standard');
  const [email, setEmail] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);

  // Back from PayHere: the payment notice can land a few seconds after the member does.
  useFocusEffect(
    React.useCallback(() => {
      if (!paid) return;
      const timer = setInterval(reload, 3000);
      return () => clearInterval(timer);
    }, [paid, reload])
  );

  const pay = async () => {
    setBusy(true);
    setFailure(null);
    try {
      const r = await api<{ url: string; fields: Record<string, string> }>('/billing/payhere/checkout', { method: 'POST', body: { plan: choice, email } });
      track('checkout_start', { plan: choice });
      postToPayHere(r.url, r.fields);
    } catch (e) {
      setFailure(e instanceof ApiError && e.code === 'payments_not_configured' ? t('plans.notConfigured') : t('common.error'));
      setBusy(false);
    }
  };

  const plan = data?.plan ?? 'free';
  const price = WEB_PRICES_LKR[choice];
  const web = Platform.OS === 'web';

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
          {t('plans.title')}
        </Text>
      </View>

      {!!paid && (
        <View className="flex-row items-center gap-2 rounded-lg bg-success-soft p-3">
          <Icon as={ShieldCheck} size={20} className="text-success" />
          <Text className="flex-1 text-sm text-success">{t('plans.paid')}</Text>
        </View>
      )}
      {data?.endsAt && (
        <Text variant="muted">
          {t(`plans.names.${plan}`)} · {t('plans.until', { date: new Date(data.endsAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }) })}
        </Text>
      )}

      <View className="gap-3">
        <PlanCard plan="free" current={plan === 'free'} selected={false} />
        {(['standard', 'premium'] as const).map((p) => (
          <PlanCard key={p} plan={p} current={plan === p} selected={choice === p} onSelect={() => setChoice(p)} />
        ))}
      </View>

      {web ? (
        <View className="gap-3 rounded-xl border border-border bg-card p-5">
          <Text variant="label">{t('plans.email')}</Text>
          <Input value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" accessibilityLabel={t('plans.email')} className="h-12 rounded-full" />
          {failure && <Text className="text-sm text-destructive">{failure}</Text>}
          <Button size="lg" className="h-14 rounded-full" disabled={busy || !/^\S+@\S+\.\S+$/.test(email) || data?.webPayments === false} onPress={pay}>
            <Text className="text-base">{t('plans.pay', { price: lkr(price) })}</Text>
          </Button>
          <Text variant="muted" className="text-center">
            {data?.webPayments === false ? t('plans.notConfigured') : t('plans.payNote')}
          </Text>
        </View>
      ) : (
        // shortcut: Google Play Billing comes once the Play Console products and an Android dev build exist.
        <Text variant="muted" className="text-center">
          {t('plans.appSoon')}
        </Text>
      )}
    </Screen>
  );
}

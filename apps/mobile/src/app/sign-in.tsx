import { Segmented } from '@/components/segmented';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { ConsentCheck } from '@/components/consent-check';
import { api } from '@/lib/api';
import { track } from '@/lib/analytics';
import { API_URL, authClient } from '@/lib/auth';
import { LANGUAGES } from '@/lib/i18n';
import { CONSENT_VERSION, otpCode, phoneNumber, toE164 } from '@suba/shared';
import { router } from 'expo-router';
import { HeartHandshake, ShieldCheck, X } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';

export default function SignIn() {
  const { t, i18n } = useTranslation();
  const [phone, setPhone] = React.useState('');
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [code, setCode] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [agreed, setAgreed] = React.useState(false);
  // Google shows only once the API has its OAuth keys.
  const [google, setGoogle] = React.useState(false);
  React.useEffect(() => {
    // Not on iOS: App Store rules would then require Sign in with Apple as well.
    if (Platform.OS === 'ios') return;
    fetch(`${API_URL}/api/auth-options`)
      .then((r) => r.json())
      .then((o) => setGoogle(!!o.google), () => undefined);
  }, []);

  async function withGoogle() {
    if (!agreed) return setError(t('legal.agreeFirst'));
    setBusy(true);
    setError(null);
    // Consent is recorded on the first profile save, which asks for it when missing.
    const { error } = await authClient.signIn.social({ provider: 'google', callbackURL: Platform.OS === 'web' ? globalThis.location?.origin : '/' });
    setBusy(false);
    if (error) setError(t('auth.googleFailed'));
  }

  async function sendCode() {
    const number = toE164(phone);
    if (!phoneNumber.safeParse(number).success) return setError(t('auth.badPhone'));
    if (!agreed) return setError(t('legal.agreeFirst'));
    setBusy(true);
    setError(null);
    const { error } = await authClient.phoneNumber.sendOtp({ phoneNumber: number });
    setBusy(false);
    if (error) return setError(t('auth.sendFailed'));
    setSentTo(number);
  }

  async function verify() {
    if (!sentTo || !otpCode.safeParse(code).success) return setError(t('auth.badCode'));
    setBusy(true);
    setError(null);
    const { error } = await authClient.phoneNumber.verify({ phoneNumber: sentTo, code });
    setBusy(false);
    if (error) return setError(t('auth.wrongCode'));
    track('sign_in', { method: 'phone' });
    // The session cookie is set; the router guard moves to the app. If this fails, saving a profile asks again.
    await api('/me/consent', { method: 'POST', body: { version: CONSENT_VERSION } }).catch(() => undefined);
  }

  return (
    <Screen edges={['top', 'bottom']} className="max-w-md gap-8 pt-2">
      {/* Back where they came from, or Browse when the page was opened directly. */}
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        accessibilityRole="button"
        accessibilityLabel={t('auth.close')}
        className="-mr-2 -mb-6 h-11 w-11 items-center justify-center self-end rounded-full active:bg-muted"
      >
        <Icon as={X} size={22} className="text-muted-foreground" />
      </Pressable>
      <View className="items-center gap-3">
        <View className="h-16 w-16 items-center justify-center rounded-full bg-primary">
          <Icon as={HeartHandshake} size={30} className="text-primary-foreground" />
        </View>
        <Text className="font-heading-bold text-3xl text-primary">suba.lk</Text>
        <Text variant="muted" className="text-center">
          {t('auth.tagline')}
        </Text>
      </View>

      <Segmented
        options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
        value={i18n.language as (typeof LANGUAGES)[number]['code']}
        onChange={(v) => i18n.changeLanguage(v)}
      />

      {!sentTo ? (
        <View className="gap-3">
          <Text variant="h3">{t('auth.phoneTitle')}</Text>
          <Text variant="muted">{t('auth.phoneHint')}</Text>
          <Input
            value={phone}
            onChangeText={setPhone}
            placeholder="077 123 4567"
            keyboardType="phone-pad"
            autoComplete="tel"
            accessibilityLabel={t('auth.phoneTitle')}
            className="h-12 rounded-full"
            onSubmitEditing={sendCode}
          />
          <ConsentCheck
            checked={agreed}
            onChange={(v) => {
              setAgreed(v);
              setError(null);
            }}
          />
          {error && <Text className="text-sm text-destructive">{error}</Text>}
          <Button size="lg" className="h-12 rounded-full" disabled={busy} onPress={sendCode}>
            <Text>{busy ? t('auth.sending') : t('auth.sendCode')}</Text>
          </Button>
          {google && (
            <Button variant="outline" size="lg" className="h-12 rounded-full" disabled={busy} onPress={withGoogle}>
              <Text>{t('auth.google')}</Text>
            </Button>
          )}
        </View>
      ) : (
        <Animated.View entering={FadeInRight.duration(240)} className="gap-3">
          <Text variant="h3">{t('auth.codeTitle')}</Text>
          <Text variant="muted">{t('auth.codeHint', { phone: sentTo })}</Text>
          <Input
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            accessibilityLabel={t('auth.codeTitle')}
            className="h-12 rounded-full text-center text-lg tracking-[8px]"
            onSubmitEditing={verify}
          />
          {error && <Text className="text-sm text-destructive">{error}</Text>}
          <Button size="lg" className="h-12 rounded-full" disabled={busy} onPress={verify}>
            <Text>{busy ? t('auth.checking') : t('auth.verify')}</Text>
          </Button>
          <Button
            variant="ghost"
            onPress={() => {
              setSentTo(null);
              setCode('');
              setError(null);
            }}
          >
            <Text>{t('auth.changeNumber')}</Text>
          </Button>
        </Animated.View>
      )}

      <View className="flex-row items-start gap-2 rounded-lg bg-secondary p-3">
        <Icon as={ShieldCheck} size={18} className="text-secondary-foreground" />
        <Text className="flex-1 text-xs text-secondary-foreground">{t('auth.privacy')}</Text>
      </View>
    </Screen>
  );
}

import { LockedPhoto } from '@/components/locked-photo';
import { authClient } from '@/lib/auth';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Progress } from '@/components/ui/progress';
import { Text } from '@/components/ui/text';
import { LANGUAGES } from '@/lib/i18n';
import { api, ApiError } from '@/lib/api';
import { useApi, type Billing } from '@/lib/people';
import { ageFrom, useMyProfile } from '@/lib/profile';
import { router, useFocusEffect } from 'expo-router';
import { BadgeCheck, Ban, ChevronRight, Crown, Download, Eye, EyeOff, FileText, IdCard, LifeBuoy, LogOut, PauseCircle, Pencil, PlayCircle, Rocket, ShieldCheck, Trash2, UsersRound, type LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Share, View } from 'react-native';

function Row({ icon, title, hint, danger, onPress }: { icon: LucideIcon; title: string; hint?: string; danger?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="min-h-14 flex-row items-center gap-3 px-4 py-3 active:bg-muted">
      <View className={danger ? 'h-10 w-10 items-center justify-center rounded-full bg-destructive/10' : 'h-10 w-10 items-center justify-center rounded-full bg-secondary'}>
        <Icon as={icon} size={20} className={danger ? 'text-destructive' : 'text-secondary-foreground'} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className={danger ? 'font-body-medium text-destructive' : 'font-body-medium'}>{title}</Text>
        {hint && <Text variant="muted">{hint}</Text>}
      </View>
      {!danger && <Icon as={ChevronRight} size={20} className="text-muted-foreground" />}
    </Pressable>
  );
}

function Group({ children }: { children: React.ReactNode }) {
  return <View className="overflow-hidden rounded-xl border border-border bg-card">{children}</View>;
}

function MyProfileCard({ my }: { my: ReturnType<typeof useMyProfile> }) {
  const { t } = useTranslation();
  const { data, error, reload } = my;
  const [busy, setBusy] = React.useState(false);
  const act = (path: string) => async () => {
    setBusy(true);
    await api(path, { method: 'POST' }).catch(() => undefined);
    setBusy(false);
    reload();
  };

  if (error) return <Text variant="muted">{t('setup.loadFailed')}</Text>;
  if (!data) return <View className="h-64 rounded-xl bg-muted" />;

  if (data.pending) {
    const p = data.pending;
    return (
      <View className="gap-4 rounded-xl border border-primary/30 bg-secondary p-5">
        <Text variant="h3">{t('setup.pendingTitle', { name: p.displayName })}</Text>
        <Text className="text-secondary-foreground">{t('setup.pendingHint')}</Text>
        <Text variant="muted">
          {t('common.years', { count: ageFrom(p.birthDate) })} · {p.city}
          {p.profession ? ` · ${p.profession}` : ''}
        </Text>
        <Button className="h-12 rounded-full" disabled={busy} onPress={act(`/profiles/pending/${p.id}/confirm`)}>
          <Text>{t('setup.confirm')}</Text>
        </Button>
        <Button variant="ghost" disabled={busy} onPress={act(`/profiles/pending/${p.id}/decline`)}>
          <Text className="text-destructive">{t('setup.decline')}</Text>
        </Button>
      </View>
    );
  }

  const me = data.profile;
  if (!me) {
    return (
      <View className="items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-card p-6">
        <Text variant="h3">{t('setup.empty')}</Text>
        <Text variant="muted" className="text-center">
          {t('setup.emptyHint')}
        </Text>
        <Button className="h-12 w-full rounded-full" onPress={() => router.push('/profile-edit')}>
          <Icon as={Pencil} size={16} />
          <Text>{t('setup.start')}</Text>
        </Button>
      </View>
    );
  }

  // Rough completeness: the optional fields and prompts a member can still add.
  const optional = [me.education, me.profession, me.heightCm, me.about].filter(Boolean).length;
  const completion = Math.min(100, 40 + optional * 10 + me.prompts.length * 4);
  return (
    <View className="items-center gap-4 rounded-xl border border-border bg-card p-6">
      <View>
        <LockedPhoto name={me.displayName} tint={0} size="md" locked={false} className="h-28 w-28 rounded-full" />
        {me.status === 'live' && (
          <View className="absolute bottom-1 right-1 h-8 w-8 items-center justify-center rounded-full border-2 border-card bg-gold-soft">
            <Icon as={BadgeCheck} size={16} className="text-gold" />
          </View>
        )}
      </View>
      <View className="items-center gap-1">
        <Text variant="h3">{me.displayName}</Text>
        <Text variant="muted">
          {t('common.years', { count: ageFrom(me.birthDate) })}
          {me.profession ? ` · ${me.profession}` : ''} · {me.city}
        </Text>
        <View className="mt-1 rounded-full bg-muted px-3 py-1">
          <Text className="text-xs font-body-medium">{t(`setup.status.${me.status}`)}</Text>
        </View>
      </View>
      <View className="w-full gap-2">
        <Text className="text-sm font-body-medium">{t('profile.complete', { percent: completion })}</Text>
        <Progress value={completion} className="h-2" />
      </View>
      <View className="w-full flex-row gap-2">
        <Button className="h-12 flex-1 rounded-full" onPress={() => router.push('/profile-edit')}>
          <Icon as={Pencil} size={16} />
          <Text>{t('profile.edit')}</Text>
        </Button>
        <Button variant="outline" size="icon" className="h-12 w-12 rounded-full" accessibilityLabel={t('profile.preview')}>
          <Icon as={Eye} size={20} />
        </Button>
      </View>
      {me.status === 'draft' && data.review?.decision === 'rejected' && (
        <View className="w-full gap-1 rounded-lg bg-destructive/10 p-3">
          <Text className="font-body-medium text-destructive">{t('setup.rejected')}</Text>
          <Text className="text-sm">{data.review.reason}</Text>
        </View>
      )}
      {data.kyc === 'passed' ? (
        <View className="flex-row items-center gap-1 rounded-full bg-gold-soft px-3 py-1">
          <Icon as={BadgeCheck} size={16} className="text-gold" />
          <Text className="text-xs font-body-medium text-gold">{t('setup.idVerified')}</Text>
        </View>
      ) : (
        <View className="w-full flex-row items-center gap-3 rounded-lg bg-muted p-3">
          <Icon as={IdCard} size={20} className="text-muted-foreground" />
          <Text variant="muted" className="flex-1">
            {t('setup.idNeeded')}
          </Text>
          {/* Stand-in until the KYC provider is chosen; the API refuses it in production. */}
          {__DEV__ && (
            <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onPress={act('/kyc/dev-pass')}>
              <Text>{t('setup.devVerify')}</Text>
            </Button>
          )}
        </View>
      )}
      {me.status === 'draft' && (
        <Button variant="secondary" className="h-12 w-full rounded-full" disabled={busy} onPress={act('/profiles/me/submit')}>
          <Text>{t('setup.submit')}</Text>
        </Button>
      )}
    </View>
  );
}

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const { data: session } = authClient.useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const my = useMyProfile();
  const status = my.data?.profile?.status;
  const billing = useApi<Billing>('/billing/me');
  const plan = billing.data?.plan ?? 'free';
  const platinum = plan === 'platinum';
  const incognito = !!my.data?.profile?.incognito;
  const boostedUntil = my.data?.profile?.boostedUntil ? new Date(my.data.profile.boostedUntil) : null;
  // The clock is read when the screen shows, not on every render.
  const [now, setNow] = React.useState(() => Date.now());
  useFocusEffect(
    React.useCallback(() => {
      setNow(Date.now());
    }, [])
  );
  const boosting = !!boostedUntil && +boostedUntil > now;
  const boostUsed = !!boostedUntil && +boostedUntil > now - 6 * 86_400_000 - 23 * 3_600_000;

  const setIncognito = async () => {
    await api('/profiles/me/incognito', { method: 'POST', body: { on: !incognito } }).catch(() => undefined);
    my.reload();
  };
  const boost = async () => {
    await api('/profiles/me/boost', { method: 'POST' }).catch(() => undefined);
    setNow(Date.now());
    my.reload();
  };
  const [deleting, setDeleting] = React.useState<'idle' | 'confirm' | 'staff'>('idle');

  const togglePause = async () => {
    await api(status === 'paused' ? '/profiles/me/resume' : '/profiles/me/pause', { method: 'POST' }).catch(() => undefined);
    my.reload();
  };
  // Two taps: the first asks, the second deletes and signs out.
  // Web downloads a JSON file; the apps hand it to the share sheet to save or send.
  const exportData = async () => {
    const data = await api('/me/export').catch(() => null);
    if (!data) return;
    const text = JSON.stringify(data, null, 2);
    if (Platform.OS !== 'web') return void Share.share({ message: text, title: 'suba.lk data' });
    const doc = (globalThis as unknown as { document: Document }).document;
    const a = doc.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = 'suba-lk-my-data.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const deleteAccount = async () => {
    if (deleting !== 'confirm') return setDeleting('confirm');
    try {
      await api('/me', { method: 'DELETE' });
      await authClient.signOut();
    } catch (e) {
      setDeleting(e instanceof ApiError && e.code === 'staff_account' ? 'staff' : 'idle');
    }
  };

  return (
    <Screen>
      <Text variant="h2" className="pt-2">
        {t('profile.title')}
      </Text>

      <MyProfileCard my={my} />

      <View className="gap-2">
        <Text variant="label">{t('profile.language')}</Text>
        <Segmented
          value={i18n.language}
          onChange={(code) => i18n.changeLanguage(code)}
          options={LANGUAGES.map((l) => ({ value: l.code as string, label: l.label }))}
        />
      </View>

      <Group>
        <Row icon={Crown} title={t('profile.plan')} hint={plan === 'free' ? t('profile.planFree') : t(`plans.names.${plan}`)} onPress={() => router.push('/plans')} />
        {status === 'live' && (
          <>
            <View className="mx-4 h-px bg-border" />
            <Row icon={Eye} title={t('profile.viewers')} onPress={() => router.push('/viewers')} />
          </>
        )}
        {platinum && !!my.data?.profile && (
          <>
            <View className="mx-4 h-px bg-border" />
            <Row icon={EyeOff} title={t('profile.incognito')} hint={t(incognito ? 'profile.incognitoOn' : 'profile.incognitoOff')} onPress={setIncognito} />
          </>
        )}
        {platinum && status === 'live' && (
          <>
            <View className="mx-4 h-px bg-border" />
            <Row
              icon={Rocket}
              title={t('profile.boost')}
              hint={
                boosting
                  ? t('profile.boosted', { time: boostedUntil!.toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' }) })
                  : boostUsed
                    ? t('profile.boostUsed')
                    : t('profile.boostHint')
              }
              onPress={boosting || boostUsed ? undefined : boost}
            />
          </>
        )}
        <View className="mx-4 h-px bg-border" />
        <Row icon={EyeOff} title={t('profile.privacy')} hint={t('profile.privacyHint')} />
        <View className="mx-4 h-px bg-border" />
        <Row icon={UsersRound} title={t('profile.family')} hint={t('profile.familyHint')} onPress={() => router.push('/profile-edit?mode=family')} />
      </Group>

      {(role === 'moderator' || role === 'admin') && (
        <Group>
          <Row icon={ShieldCheck} title={t('moderation.title')} hint={t('moderation.rowHint')} onPress={() => router.push('/moderation')} />
        </Group>
      )}

      <Group>
        {(status === 'live' || status === 'paused') && (
          <>
            <Row
              icon={status === 'paused' ? PlayCircle : PauseCircle}
              title={t(status === 'paused' ? 'profile.resume' : 'profile.pause')}
              hint={t(status === 'paused' ? 'profile.resumeHint' : 'profile.pauseHint')}
              onPress={togglePause}
            />
            <View className="mx-4 h-px bg-border" />
          </>
        )}
        {!!my.data?.profile && (
          <>
            <Row icon={Ban} title={t('profile.blocked')} onPress={() => router.push('/blocked')} />
            <View className="mx-4 h-px bg-border" />
          </>
        )}
        <Row icon={Download} title={t('profile.exportData')} hint={t('profile.exportHint')} onPress={exportData} />
        <View className="mx-4 h-px bg-border" />
        <Row icon={FileText} title={t('profile.legal')} onPress={() => router.push('/legal/terms')} />
        <View className="mx-4 h-px bg-border" />
        <Row icon={LifeBuoy} title={t('profile.help')} />
        <View className="mx-4 h-px bg-border" />
        <Row icon={LogOut} title={t('profile.signOut')} danger onPress={() => authClient.signOut()} />
        <View className="mx-4 h-px bg-border" />
        <Row
          icon={Trash2}
          title={t('profile.deleteAccount')}
          hint={t(deleting === 'confirm' ? 'profile.deleteConfirm' : deleting === 'staff' ? 'profile.deleteStaff' : 'profile.deleteHint')}
          danger
          onPress={deleteAccount}
        />
      </Group>
    </Screen>
  );
}

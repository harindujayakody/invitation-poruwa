import { Chip } from '@/components/chip';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { ConsentCheck } from '@/components/consent-check';
import { PhotoManager } from '@/components/photo-manager';
import { api, ApiError } from '@/lib/api';
import type { MyProfile } from '@/lib/profile';
import { cn } from '@/lib/utils';
import { CASTES, CONSENT_VERSION, GENDERS, MARITAL_STATUSES, MOTHER_TONGUES, profileInput, PROMPTS, RELIGIONS } from '@suba/shared';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

type Form = Record<string, string>;
const OPTIONAL = ['lastName', 'abroadCountry', 'education', 'profession', 'heightCm', 'about'] as const;

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactElement<{ accessibilityLabel?: string }> | React.ReactNode }) {
  // Inputs take the field's label, so screen readers say more than "text field".
  const labelled = React.Children.map(children, (c) => (React.isValidElement<{ accessibilityLabel?: string }>(c) && c.type === Input ? React.cloneElement(c, { accessibilityLabel: label }) : c));
  return (
    <View className="gap-2">
      <Text variant="label">{label}</Text>
      {labelled}
      {error && <Text className="text-sm text-destructive">{error}</Text>}
    </View>
  );
}

function Choice<T extends string>({ options, value, onChange, label }: { options: readonly T[]; value: string; onChange: (v: T) => void; label: (v: T) => string }) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((o) => (
        <Chip key={o} label={label(o)} selected={value === o} onPress={() => onChange(o)} />
      ))}
    </View>
  );
}

// Back to where the member came from, or to the Profile tab when the form was opened directly.
const leave = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

// Create or edit my profile, which is also my ad.
export default function ProfileEdit() {
  const { t } = useTranslation();
  const [form, setForm] = React.useState<Form>({ gender: 'woman' });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  const [askConsent, setAskConsent] = React.useState(false);
  const [agreed, setAgreed] = React.useState(false);
  const set = (k: string) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  React.useEffect(() => {
    api<{ profile: MyProfile | null }>('/profiles/me').then(({ profile }) => {
      if (!profile) return;
      const f: Form = {};
      for (const [k, v] of Object.entries(profile)) if (typeof v === 'string' || typeof v === 'number') f[k] = String(v);
      for (const p of profile.prompts) f[`prompt:${p.prompt}`] = p.answer;
      f.showCaste = String(!!profile.showCaste);
      setForm(f);
    });
  }, []);

  async function save() {
    const body = {
      displayName: form.displayName ?? '',
      gender: form.gender,
      birthDate: form.birthDate ?? '',
      city: form.city ?? '',
      contactEmail: form.contactEmail ?? '',
      religion: form.religion,
      motherTongue: form.motherTongue,
      maritalStatus: form.maritalStatus,
      caste: form.caste || null,
      showCaste: !!form.caste && form.showCaste === 'true',
      ...Object.fromEntries(OPTIONAL.map((k) => [k, form[k]?.trim() ? (k === 'heightCm' ? Number(form[k]) : form[k].trim()) : null])),
      prompts: PROMPTS.filter((p) => form[`prompt:${p}`]?.trim()).map((p) => ({ prompt: p, answer: form[`prompt:${p}`].trim() })),
    };
    const parsed = profileInput.safeParse(body);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), t(`setup.errors.${String(i.path[0])}`, { defaultValue: t('setup.errors.generic') })])));
      return;
    }
    setErrors({});
    setBusy(true);
    setFailed(null);
    try {
      if (askConsent) await api('/me/consent', { method: 'POST', body: { version: CONSENT_VERSION } });
      await api('/profiles/me', { method: 'PUT', body: parsed.data });
      leave();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'consent_required') setAskConsent(true);
      setFailed(t(`setup.failed.${e instanceof ApiError ? e.code : 'generic'}`, { defaultValue: t('setup.failed.generic') }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-2 pt-2">
        <Pressable onPress={leave} accessibilityRole="button" accessibilityLabel={t('common.back')} className="h-11 w-11 items-center justify-center rounded-full active:bg-muted">
          <Icon as={ArrowLeft} size={22} />
        </Pressable>
        <Text variant="h2" className="flex-1">
          {t('setup.title')}
        </Text>
      </View>
      <Text variant="muted">{t('setup.intro')}</Text>

      <Field label={t('setup.displayName')} error={errors.displayName}>
        <Input accessibilityLabel={t('setup.displayName')} value={form.displayName ?? ''} onChangeText={set('displayName')} className="h-12 rounded-full" />
      </Field>
      <Field label={t('setup.lastName')} error={errors.lastName}>
        <Input accessibilityLabel={t('setup.lastName')} value={form.lastName ?? ''} onChangeText={set('lastName')} className="h-12 rounded-full" />
        <Text variant="muted">{t('setup.lastNameHint')}</Text>
      </Field>
      <Field label={t('setup.gender')}>
        <Segmented options={GENDERS.map((g) => ({ value: g, label: t(`setup.genders.${g}`) }))} value={form.gender} onChange={set('gender')} />
      </Field>
      <Field label={t('setup.birthDate')} error={errors.birthDate}>
        <Input accessibilityLabel={t('setup.birthDate')} value={form.birthDate ?? ''} onChangeText={set('birthDate')} placeholder="1996-04-12" keyboardType="numbers-and-punctuation" className="h-12 rounded-full" />
      </Field>
      <Field label={t('setup.city')} error={errors.city}>
        <Input accessibilityLabel={t('setup.city')} value={form.city ?? ''} onChangeText={set('city')} placeholder="Kandy" className="h-12 rounded-full" />
      </Field>
      <Field label={t('setup.contactEmail')} error={errors.contactEmail}>
        <Input
          accessibilityLabel={t('setup.contactEmail')}
          value={form.contactEmail ?? ''}
          onChangeText={set('contactEmail')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          className="h-12 rounded-full"
        />
        <Text variant="muted">{t('setup.contactEmailHint')}</Text>
      </Field>
      <Field label={t('setup.abroadCountry')}>
        <Input accessibilityLabel={t('setup.abroadCountry')} value={form.abroadCountry ?? ''} onChangeText={set('abroadCountry')} placeholder={t('setup.abroadHint')} className="h-12 rounded-full" />
      </Field>
      <Field label={t('setup.religion')} error={errors.religion}>
        <Choice options={RELIGIONS} value={form.religion} onChange={set('religion')} label={(v) => t(`setup.religions.${v}`)} />
      </Field>
      <Field label={t('setup.motherTongue')} error={errors.motherTongue}>
        <Choice options={MOTHER_TONGUES} value={form.motherTongue} onChange={set('motherTongue')} label={(v) => t(`setup.tongues.${v}`)} />
      </Field>
      <Field label={t('setup.maritalStatus')} error={errors.maritalStatus}>
        <Choice options={MARITAL_STATUSES} value={form.maritalStatus} onChange={set('maritalStatus')} label={(v) => t(`setup.marital.${v}`)} />
      </Field>
      <Field label={t('setup.casteOptional')}>
        {/* Tapping the chosen caste again clears it. */}
        <Choice options={CASTES} value={form.caste ?? ''} onChange={(v) => setForm((f) => ({ ...f, caste: f.caste === v ? '' : v }))} label={(v) => t(`setup.castes.${v}`)} />
        {!!form.caste && (
          <Segmented
            options={[
              { value: 'false', label: t('setup.casteHidden') },
              { value: 'true', label: t('setup.casteShown') },
            ]}
            value={form.showCaste === 'true' ? 'true' : 'false'}
            onChange={set('showCaste')}
          />
        )}
        <Text variant="muted">{t('setup.casteHint')}</Text>
      </Field>
      <Field label={t('setup.education')}>
        <Input accessibilityLabel={t('setup.education')} value={form.education ?? ''} onChangeText={set('education')} className="h-12 rounded-full" />
      </Field>
      <Field label={t('setup.profession')}>
        <Input accessibilityLabel={t('setup.profession')} value={form.profession ?? ''} onChangeText={set('profession')} className="h-12 rounded-full" />
      </Field>
      <Field label={t('setup.heightCm')} error={errors.heightCm}>
        <Input accessibilityLabel={t('setup.heightCm')} value={form.heightCm ?? ''} onChangeText={set('heightCm')} keyboardType="number-pad" placeholder="165" className="h-12 rounded-full" />
      </Field>
      <Field label={t('setup.about')}>
        <Input accessibilityLabel={t('setup.about')} value={form.about ?? ''} onChangeText={set('about')} multiline className="min-h-28 rounded-2xl py-3" textAlignVertical="top" />
      </Field>

      {/* Uploads need a saved profile to attach to. */}
      {form.id ? <PhotoManager /> : <Text variant="muted">{t('photos.saveFirst')}</Text>}

      <View className="gap-3">
        <Text variant="h3">{t('setup.promptsTitle')}</Text>
        <Text variant="muted">{t('setup.promptsHint')}</Text>
        {PROMPTS.map((p) => (
          <View key={p} className={cn('gap-2 rounded-xl border border-border bg-card p-4', form[`prompt:${p}`] && 'border-primary/40 bg-secondary/40')}>
            <Text className="font-body-semibold text-primary">{t(`setup.prompts.${p}`)}</Text>
            <Input value={form[`prompt:${p}`] ?? ''} onChangeText={set(`prompt:${p}`)} accessibilityLabel={t(`setup.prompts.${p}`)} multiline className="min-h-16 rounded-xl py-2" textAlignVertical="top" />
          </View>
        ))}
      </View>

      {Object.keys(errors).length > 0 && <Text className="text-sm text-destructive">{t('setup.fixErrors')}</Text>}
      {askConsent && <ConsentCheck checked={agreed} onChange={setAgreed} />}
      {failed && <Text className="text-sm text-destructive">{failed}</Text>}
      <Button size="lg" className="h-12 rounded-full" disabled={busy || (askConsent && !agreed)} onPress={save}>
        <Text>{busy ? t('setup.saving') : t('setup.save')}</Text>
      </Button>
    </Screen>
  );
}

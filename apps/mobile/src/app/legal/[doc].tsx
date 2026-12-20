import { Screen } from '@/components/screen';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

// Terms, rules and privacy are linked from sign-up; deletion and safety are the pages Google Play asks for.
const DOCS = ['terms', 'rules', 'privacy', 'deletion', 'safety'] as const;
type Doc = (typeof DOCS)[number];
// shortcut: placeholder contact and date until the company's legal details are final; update before launch.
export const CONTACT_EMAIL = 'privacy@suba.lk';
const UPDATED = '2026-12-20';

// Public pages (no sign-in), so the stores and the website can link to them.
export default function LegalScreen() {
  const { t, i18n } = useTranslation();
  const { doc: param } = useLocalSearchParams<{ doc: string }>();
  const doc: Doc = DOCS.includes(param as Doc) ? (param as Doc) : 'terms';
  const sections = t(`legal.${doc}`, { returnObjects: true }) as { h: string; p: string }[];
  return (
    <Screen edges={['top', 'bottom']} className="max-w-2xl">
      <View className="flex-row items-center gap-2 pt-2">
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          className="h-11 w-11 items-center justify-center rounded-full active:bg-muted"
        >
          <Icon as={ArrowLeft} size={22} />
        </Pressable>
        <Text variant="h2" className="flex-1" accessibilityRole="header">
          {t(`legal.titles.${doc}`)}
        </Text>
      </View>
      <Text variant="muted">
        {t('legal.updated', { date: new Date(UPDATED).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }) })} · {t('legal.draft')}
      </Text>
      {sections.map((s) => (
        <View key={s.h} className="gap-1.5">
          <Text variant="h3">{s.h}</Text>
          <Text className="leading-6">{s.p}</Text>
        </View>
      ))}
      <Text variant="muted">{t('legal.contact', { email: CONTACT_EMAIL })}</Text>
      <View className="flex-row flex-wrap gap-4">
        {DOCS.filter((d) => d !== doc).map((d) => (
          <Text key={d} className="font-body-semibold text-primary underline" onPress={() => router.replace(`/legal/${d}`)}>
            {t(`legal.titles.${d}`)}
          </Text>
        ))}
      </View>
    </Screen>
  );
}

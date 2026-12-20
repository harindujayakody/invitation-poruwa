import { LockedPhoto } from '@/components/locked-photo';
import { MatchCard } from '@/components/match-card';
import { ProfileRow } from '@/components/profile-row';
import { Screen } from '@/components/screen';
import { SectionHeader } from '@/components/section-header';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Progress } from '@/components/ui/progress';
import { Text } from '@/components/ui/text';
import { ME, PROFILES } from '@/lib/mock';
import { router } from 'expo-router';
import { Bell, ShieldCheck } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

export default function HomeScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  const daily = PROFILES.slice(0, 4);
  const cardWidth = Math.min(width - 56, 340);

  return (
    <Screen>
      <View className="flex-row items-center justify-between gap-4 pt-2">
        <View className="flex-1 gap-1">
          <Text variant="h2">{t('home.greeting', { name: ME.name })}</Text>
          <Text variant="muted">{t('home.subtitle')}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Notifications" className="h-11 w-11 items-center justify-center rounded-full border border-border bg-card">
          <Icon as={Bell} size={20} />
          <View className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary" />
        </Pressable>
        <Pressable onPress={() => router.navigate('/profile')} accessibilityRole="button" accessibilityLabel={ME.fullName}>
          <LockedPhoto name={ME.name} tint={ME.tint} size="sm" locked={false} className="h-11 w-11 rounded-full" />
        </Pressable>
      </View>

      <View className="gap-4 rounded-xl bg-primary p-5">
        <View className="flex-row items-start gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-full bg-white/20">
            <Icon as={ShieldCheck} size={24} className="text-primary-foreground" />
          </View>
          <View className="flex-1 gap-1">
            <Text className="font-heading text-lg text-primary-foreground">{t('home.verifyTitle')}</Text>
            <Text className="text-sm text-primary-foreground/90">{t('home.verifyBody')}</Text>
          </View>
        </View>
        <View className="gap-2">
          <Progress value={(ME.verifySteps.done / ME.verifySteps.total) * 100} className="h-2 bg-white/25" indicatorClassName="bg-white" />
          <Text className="text-xs font-body-medium text-primary-foreground/90">
            {t('home.stepsDone', { done: ME.verifySteps.done, total: ME.verifySteps.total })}
          </Text>
        </View>
        <Button variant="secondary" size="lg" className="h-12 self-start rounded-full bg-white px-6">
          <Text className="text-primary">{t('home.verifyAction')}</Text>
        </Button>
      </View>

      <SectionHeader title={t('home.todaysMatches')} hint={t('home.todaysMatchesHint')} action={t('common.seeAll')} onAction={() => router.navigate('/search')} />
      {wide ? (
        <View className="flex-row flex-wrap gap-4">
          {daily.map((p) => (
            <View key={p.id} className="min-w-[280px] flex-1 basis-[45%]">
              <MatchCard profile={p} />
            </View>
          ))}
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardWidth + 16}
          decelerationRate="fast"
          className="-mx-5"
          contentContainerClassName="gap-4 px-5 pb-2"
        >
          {daily.map((p) => (
            <View key={p.id} style={{ width: cardWidth }}>
              <MatchCard profile={p} />
            </View>
          ))}
        </ScrollView>
      )}

      <SectionHeader title={t('home.newMembers')} />
      <View className="gap-2">
        {PROFILES.slice(3).map((p) => (
          <ProfileRow key={p.id} profile={p} className="border border-border" />
        ))}
      </View>
    </Screen>
  );
}

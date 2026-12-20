import { LockedPhoto } from '@/components/locked-photo';
import { PressableScale } from '@/components/pressable-scale';
import { VerifiedBadges } from '@/components/verified-badges';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { Profile } from '@/lib/mock';
import { router } from 'expo-router';
import { Check, Heart, HeartHandshake, MapPin } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

// The large card used for daily matches: photo tile, who they are, why they match, one primary action.
export function MatchCard({ profile }: { profile: Profile }) {
  const { t } = useTranslation();
  const [sent, setSent] = React.useState(false);
  const open = () => router.push(`/profile/${profile.id}`);
  return (
    <View className="overflow-hidden rounded-xl border border-border bg-card shadow-sm shadow-primary/10">
      <PressableScale onPress={open} accessibilityRole="button" accessibilityLabel={`${profile.name}, ${profile.age}`} scaleTo={0.985}>
        <LockedPhoto name={profile.name} tint={profile.tint} className="aspect-[4/3] w-full" />
        <View className="gap-3 px-4 pt-4">
          <View className="gap-1">
            <View className="flex-row items-baseline gap-2">
              <Text variant="h3">{profile.name}</Text>
              <Text className="text-muted-foreground">{t('common.years', { count: profile.age })}</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Icon as={MapPin} size={16} className="text-muted-foreground" />
              <Text variant="muted" numberOfLines={1}>
                {profile.profession} · {profile.abroad ? `${profile.city}, ${profile.abroad}` : profile.city}
              </Text>
            </View>
          </View>
          <VerifiedBadges badges={profile.badges} />
          <View className="gap-2 rounded-lg bg-secondary p-3">
            <View className="flex-row items-center gap-1.5">
              <Icon as={HeartHandshake} size={16} className="text-secondary-foreground" />
              <Text className="text-xs font-body-semibold text-secondary-foreground">{t('home.whyMatch')}</Text>
            </View>
            <View className="flex-row flex-wrap gap-1.5">
              {profile.reasons.map((r) => (
                <View key={r} className="rounded-full bg-card px-2.5 py-1">
                  <Text className="text-xs text-foreground">{r}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </PressableScale>
      <View className="p-4">
        <Button
          size="lg"
          variant={sent ? 'secondary' : 'default'}
          disabled={sent}
          onPress={() => setSent(true)}
          className="h-12 rounded-full"
        >
          {sent ? (
            <Animated.View entering={ZoomIn.springify()}>
              <Icon as={Check} size={20} />
            </Animated.View>
          ) : (
            <Icon as={Heart} size={20} />
          )}
          <Text>{sent ? t('common.interestSent') : t('common.sendInterest')}</Text>
        </Button>
      </View>
    </View>
  );
}

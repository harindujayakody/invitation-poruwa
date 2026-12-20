import { AdTag } from '@/components/ad-tag';
import { LockedPhoto } from '@/components/locked-photo';
import { PressableScale } from '@/components/pressable-scale';
import { VerifiedBadges } from '@/components/verified-badges';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { Profile } from '@/lib/mock';
import { cn } from '@/lib/utils';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

type Props = { profile: Profile; trailing?: React.ReactNode; subtitle?: string; onPress?: () => void; className?: string };

// Compact list item: small photo tile, name and age, one line of detail, verification.
export function ProfileRow({ profile, trailing, subtitle, onPress, className }: Props) {
  const { t } = useTranslation();
  return (
    <PressableScale
      onPress={onPress ?? (() => router.push(`/profile/${profile.id}`))}
      accessibilityRole="button"
      className={cn('min-h-[72px] flex-row items-center gap-3 rounded-lg bg-card p-3', className)}
    >
      <View>
        <LockedPhoto name={profile.name} tint={profile.tint} size="sm" className="h-14 w-14 rounded-2xl" />
        {profile.lastActive === null && (
          <View className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-2 border-card bg-success" />
        )}
      </View>
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-baseline gap-1.5">
          <Text className="font-body-semibold" numberOfLines={1}>
            {profile.name}
          </Text>
          <Text variant="muted">{t('common.years', { count: profile.age })}</Text>
        </View>
        <Text variant="muted" numberOfLines={1}>
          {subtitle ?? `${profile.profession} · ${profile.city}`}
        </Text>
        <VerifiedBadges badges={profile.badges} compact />
        <AdTag profile={profile} />
      </View>
      {trailing ?? <Icon as={ChevronRight} size={20} className="text-muted-foreground" />}
    </PressableScale>
  );
}

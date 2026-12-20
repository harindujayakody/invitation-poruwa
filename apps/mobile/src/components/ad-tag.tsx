import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { Profile } from '@/lib/mock';
import { cn } from '@/lib/utils';
import { Crown, Info } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

// Marks a Premium ad as Featured, and an example ad as Sample so nobody mistakes it for a real member.
export function AdTag({ profile, className }: { profile: Profile; className?: string }) {
  const { t } = useTranslation();
  if (!profile.sample && !profile.featured) return null;
  const sample = !!profile.sample;
  return (
    <View className={cn('flex-row items-center gap-1 self-start rounded-full px-2 py-0.5', sample ? 'bg-muted' : 'bg-primary', className)}>
      <Icon as={sample ? Info : Crown} size={12} className={sample ? 'text-muted-foreground' : 'text-primary-foreground'} />
      <Text className={cn('text-[11px] font-body-semibold', sample ? 'text-muted-foreground' : 'text-primary-foreground')}>{t(sample ? 'ads.sample' : 'ads.featured')}</Text>
    </View>
  );
}

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { Badge } from '@/lib/mock';
import { cn } from '@/lib/utils';
import { BadgeCheck, Briefcase, GraduationCap, IdCard, Phone, type LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

const ICONS: Record<Badge, LucideIcon> = { phone: Phone, id: IdCard, education: GraduationCap, profession: Briefcase };

// Soft gold is reserved for verification, nowhere else.
export function VerifiedBadges({ badges, compact = false }: { badges: Badge[]; compact?: boolean }) {
  const { t } = useTranslation();
  // Nothing verified (sample ads): show nothing rather than "Verified · 0/4".
  if (!badges.length) return null;
  if (compact) {
    const fully = badges.includes('id');
    return (
      <View className="flex-row items-center gap-1">
        <Icon as={BadgeCheck} size={16} className={fully ? 'text-gold' : 'text-muted-foreground'} />
        <Text className={cn('text-xs font-body-medium', fully ? 'text-gold' : 'text-muted-foreground')}>
          {t('common.verified')} · {badges.length}/4
        </Text>
      </View>
    );
  }
  return (
    <View className="flex-row flex-wrap gap-1.5">
      {badges.map((b) => (
        <View key={b} className="flex-row items-center gap-1 rounded-full bg-gold-soft px-2.5 py-1">
          <Icon as={ICONS[b]} size={16} className="text-gold" />
          <Text className="text-xs font-body-medium text-gold">{t(`badges.${b}`)}</Text>
        </View>
      ))}
    </View>
  );
}

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { PHOTO_TINTS, PHOTO_TINTS_DARK } from '@/lib/mock';
import { cn } from '@/lib/utils';
import { Lock } from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

type Props = { name: string; tint: number; className?: string; size?: 'sm' | 'md' | 'lg'; showHint?: boolean; locked?: boolean };

// Stands in for photos until a mutual match (and until R2 storage exists): soft tint, initial, lock.
export function LockedPhoto({ name, tint, className, size = 'lg', showHint = true, locked = true }: Props) {
  const { t } = useTranslation();
  const tints = useColorScheme().colorScheme === 'dark' ? PHOTO_TINTS_DARK : PHOTO_TINTS;
  const [bg, fg] = tints[tint % tints.length];
  const initialSize = { sm: 'text-xl', md: 'text-4xl', lg: 'text-7xl' }[size];
  return (
    <View
      className={cn('items-center justify-center overflow-hidden', className)}
      style={{ backgroundColor: bg }}
      accessibilityLabel={locked ? t('common.photosLocked') : name}
    >
      <Text className={cn('font-heading-bold', initialSize)} style={{ color: fg, opacity: 0.85 }}>
        {name.charAt(0)}
      </Text>
      {locked && size !== 'sm' && (
        <View className="absolute right-3 top-3 h-8 w-8 items-center justify-center rounded-full bg-background/80">
          <Icon as={Lock} size={16} color={fg} />
        </View>
      )}
      {locked && showHint && size === 'lg' && (
        <View className="absolute bottom-3 left-3 right-3 rounded-full bg-background/85 px-3 py-1.5">
          <Text className="text-center text-xs font-body-medium" style={{ color: fg }} numberOfLines={1}>
            {t('common.photosLocked')}
          </Text>
        </View>
      )}
    </View>
  );
}

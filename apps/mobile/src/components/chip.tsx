import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { Pressable } from 'react-native';

// Filter chip; selected state uses the primary pink.
export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={cn(
        'h-11 justify-center rounded-full border px-4',
        selected ? 'border-primary bg-primary' : 'border-border bg-card active:bg-accent'
      )}
    >
      <Text className={cn('text-sm font-body-medium', selected ? 'text-primary-foreground' : 'text-foreground')}>{label}</Text>
    </Pressable>
  );
}

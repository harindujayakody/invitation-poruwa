import { Text } from '@/components/ui/text';
import { Pressable, View } from 'react-native';

export function SectionHeader({ title, hint, action, onAction }: { title: string; hint?: string; action?: string; onAction?: () => void }) {
  return (
    <View className="flex-row items-end justify-between gap-4">
      <View className="flex-1 gap-0.5">
        <Text variant="h3">{title}</Text>
        {hint && <Text variant="muted">{hint}</Text>}
      </View>
      {action && (
        <Pressable onPress={onAction} hitSlop={12} className="min-h-11 justify-center" accessibilityRole="button">
          <Text className="text-sm font-body-semibold text-primary">{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

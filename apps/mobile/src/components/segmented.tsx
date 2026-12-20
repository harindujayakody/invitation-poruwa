import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import * as React from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

type Option<T extends string> = { value: T; label: string; count?: number };

// Segmented control with a sliding pill under the selected option.
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  const [width, setWidth] = React.useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segment = width / options.length;
  // Layout lives inside the animated style too: Android keeps only the animated style on an Animated.View.
  const pill = useAnimatedStyle(() => ({
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    width: segment,
    transform: [{ translateX: withTiming(index * segment, { duration: 220 }) }],
  }));
  return (
    <View
      className="flex-row rounded-full bg-muted p-1"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width - 8)}
      accessibilityRole="tablist"
    >
      {/* Animated views take only an animated style; their classes go on a plain child. */}
      {width > 0 && (
        <Animated.View style={pill}>
          <View className="flex-1 rounded-full bg-card shadow-sm shadow-black/10" />
        </Animated.View>
      )}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            className="h-11 flex-1 flex-row items-center justify-center gap-1.5"
          >
            <Text className={cn('text-sm font-body-semibold', active ? 'text-foreground' : 'text-muted-foreground')}>
              {o.label}
            </Text>
            {!!o.count && (
              <View className={cn('min-w-5 rounded-full px-1.5', active ? 'bg-primary' : 'bg-border')}>
                <Text className={cn('text-center text-xs font-body-semibold', active ? 'text-primary-foreground' : 'text-muted-foreground')}>
                  {o.count}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

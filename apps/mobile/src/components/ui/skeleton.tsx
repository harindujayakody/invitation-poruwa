import { cn } from '@/lib/utils';
import * as React from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

// Soft pulsing block shown in place of content that is still loading.
// The pulse is an Animated.View with only an animated style (layout included): Android drops anything else on it.
export function Skeleton({ className }: { className?: string }) {
  const opacity = useSharedValue(1);
  React.useEffect(() => {
    opacity.set(withRepeat(withTiming(0.45, { duration: 750 }), -1, true));
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: opacity.get() }));
  return (
    <View className={cn('overflow-hidden rounded-xl', className)}>
      <Animated.View style={style}>
        <View className="flex-1 bg-muted" />
      </Animated.View>
    </View>
  );
}

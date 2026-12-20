import { cn } from '@/lib/utils';
import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

// Soft pulsing block shown in place of content that is still loading.
// The pulse sits on an inner view with no className: Android drops classes on an animated view that also has an animated style.
export function Skeleton({ className }: { className?: string }) {
  const opacity = useSharedValue(1);
  React.useEffect(() => {
    opacity.set(withRepeat(withTiming(0.45, { duration: 750 }), -1, true));
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <View className={cn('overflow-hidden rounded-xl', className)}>
      <Animated.View style={[StyleSheet.absoluteFill, style]}>
        <View className="flex-1 bg-muted" />
      </Animated.View>
    </View>
  );
}

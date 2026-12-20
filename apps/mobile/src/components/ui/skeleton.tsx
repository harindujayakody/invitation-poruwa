import { cn } from '@/lib/utils';
import * as React from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

// Soft pulsing block shown in place of content that is still loading.
export function Skeleton({ className }: { className?: string }) {
  const opacity = useSharedValue(1);
  React.useEffect(() => {
    opacity.set(withRepeat(withTiming(0.45, { duration: 750 }), -1, true));
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={style} className={cn('rounded-xl bg-muted', className)} />;
}

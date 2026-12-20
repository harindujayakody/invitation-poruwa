import { cn } from '@/lib/utils';
import * as React from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

type ScreenProps = {
  children: React.ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  className?: string;
  footer?: React.ReactNode;
};

// Every page enters with the same quick, quiet fade. No slide: the sidebar and background stay put, only the content changes.
export const pageEnter = FadeIn.duration(180);

export function Screen({ children, scroll = true, edges = ['top'], className, footer }: ScreenProps) {
  const body = (
    <Animated.View entering={pageEnter} className={cn('w-full max-w-3xl self-center gap-6 px-5 pb-8 pt-2', className)}>
      {children}
    </Animated.View>
  );
  return (
    <SafeAreaView edges={edges} className="flex-1 bg-background">
      {scroll ? (
        <ScrollView className="flex-1" contentContainerClassName="pb-6" showsVerticalScrollIndicator={false}>
          {body}
        </ScrollView>
      ) : (
        <View className="flex-1">{body}</View>
      )}
      {footer}
    </SafeAreaView>
  );
}

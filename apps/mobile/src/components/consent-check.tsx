import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { Trans, useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

const link = (doc: 'terms' | 'rules' | 'privacy') => (
  <Text className="text-sm font-body-semibold text-primary underline" onPress={() => router.push(`/legal/${doc}`)} />
);

// The 18+ and terms agreement, recorded on the server as PDPA consent.
export function ConsentCheck({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-start gap-3">
      <Pressable
        onPress={() => onChange(!checked)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={t('legal.agree').replace(/<\/?\w+>/g, '')}
        hitSlop={10}
        className={cn('mt-0.5 h-6 w-6 items-center justify-center rounded-md border-2', checked ? 'border-primary bg-primary' : 'border-border')}
      >
        {checked && <Icon as={Check} size={16} className="text-primary-foreground" />}
      </Pressable>
      <Text className="flex-1 text-sm">
        <Trans i18nKey="legal.agree" components={{ terms: link('terms'), rules: link('rules'), privacy: link('privacy') }} />
      </Text>
    </View>
  );
}

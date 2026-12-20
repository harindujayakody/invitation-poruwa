import { LockedPhoto } from '@/components/locked-photo';
import { PressableScale } from '@/components/pressable-scale';
import { Screen } from '@/components/screen';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { CONVERSATIONS, profileById } from '@/lib/mock';
import { router } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

export default function MessagesScreen() {
  const { t } = useTranslation();
  return (
    <Screen>
      <Text variant="h2" className="pt-2">
        {t('messages.title')}
      </Text>
      <View className="flex-row items-center gap-2 rounded-lg bg-success-soft p-3">
        <Icon as={ShieldCheck} size={20} className="text-success" />
        <Text className="flex-1 text-sm text-success">{t('messages.hint')}</Text>
      </View>
      <View className="gap-2">
        {CONVERSATIONS.map((c) => {
          const p = profileById(c.profileId);
          if (!p) return null;
          const last = c.messages[c.messages.length - 1];
          return (
            <PressableScale
              key={c.id}
              onPress={() => router.push(`/chat/${c.id}`)}
              accessibilityRole="button"
              accessibilityLabel={p.name}
              className="min-h-[76px] flex-row items-center gap-3 rounded-xl border border-border bg-card p-3"
            >
              <View>
                <LockedPhoto name={p.name} tint={p.tint} size="sm" locked={false} className="h-14 w-14 rounded-full" />
                {p.lastActive === null && <View className="absolute bottom-0 right-0 h-4 w-4 rounded-full border-2 border-card bg-success" />}
              </View>
              <View className="flex-1 gap-0.5">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="font-body-semibold">{p.name}</Text>
                  <Text className="text-xs text-muted-foreground">{last.time}</Text>
                </View>
                <View className="flex-row items-center gap-2">
                  <Text numberOfLines={1} className={c.unread ? 'flex-1 text-sm font-body-medium text-foreground' : 'flex-1 text-sm text-muted-foreground'}>
                    {last.text}
                  </Text>
                  {c.unread > 0 && (
                    <View className="h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5">
                      <Text className="text-xs font-body-semibold text-primary-foreground">{c.unread}</Text>
                    </View>
                  )}
                </View>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </Screen>
  );
}

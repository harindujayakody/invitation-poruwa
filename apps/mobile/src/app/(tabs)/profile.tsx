import { LockedPhoto } from '@/components/locked-photo';
import { authClient } from '@/lib/auth';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Progress } from '@/components/ui/progress';
import { Text } from '@/components/ui/text';
import { LANGUAGES } from '@/lib/i18n';
import { ME } from '@/lib/mock';
import { BadgeCheck, ChevronRight, Crown, Eye, EyeOff, LifeBuoy, LogOut, PauseCircle, Pencil, UsersRound, type LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

function Row({ icon, title, hint, danger, onPress }: { icon: LucideIcon; title: string; hint?: string; danger?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="min-h-14 flex-row items-center gap-3 px-4 py-3 active:bg-muted">
      <View className={danger ? 'h-10 w-10 items-center justify-center rounded-full bg-destructive/10' : 'h-10 w-10 items-center justify-center rounded-full bg-secondary'}>
        <Icon as={icon} size={20} className={danger ? 'text-destructive' : 'text-secondary-foreground'} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className={danger ? 'font-body-medium text-destructive' : 'font-body-medium'}>{title}</Text>
        {hint && <Text variant="muted">{hint}</Text>}
      </View>
      {!danger && <Icon as={ChevronRight} size={20} className="text-muted-foreground" />}
    </Pressable>
  );
}

function Group({ children }: { children: React.ReactNode }) {
  return <View className="overflow-hidden rounded-xl border border-border bg-card">{children}</View>;
}

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  return (
    <Screen>
      <Text variant="h2" className="pt-2">
        {t('profile.title')}
      </Text>

      <View className="items-center gap-4 rounded-xl border border-border bg-card p-6">
        <View>
          <LockedPhoto name={ME.name} tint={ME.tint} size="md" locked={false} className="h-28 w-28 rounded-full" />
          <View className="absolute bottom-1 right-1 h-8 w-8 items-center justify-center rounded-full border-2 border-card bg-gold-soft">
            <Icon as={BadgeCheck} size={16} className="text-gold" />
          </View>
        </View>
        <View className="items-center gap-1">
          <Text variant="h3">{ME.fullName}</Text>
          <Text variant="muted">
            {t('common.years', { count: ME.age })} · {ME.profession} · {ME.city}
          </Text>
        </View>
        <View className="w-full gap-2">
          <View className="flex-row justify-between">
            <Text className="text-sm font-body-medium">{t('profile.complete', { percent: ME.completion })}</Text>
          </View>
          <Progress value={ME.completion} className="h-2" />
          <Text variant="muted">{t('profile.completeHint')}</Text>
        </View>
        <View className="w-full flex-row gap-2">
          <Button className="h-12 flex-1 rounded-full">
            <Icon as={Pencil} size={16} />
            <Text>{t('profile.edit')}</Text>
          </Button>
          <Button variant="outline" size="icon" className="h-12 w-12 rounded-full" accessibilityLabel={t('profile.preview')}>
            <Icon as={Eye} size={20} />
          </Button>
        </View>
      </View>

      <View className="gap-2">
        <Text variant="label">{t('profile.language')}</Text>
        <Segmented
          value={i18n.language}
          onChange={(code) => i18n.changeLanguage(code)}
          options={LANGUAGES.map((l) => ({ value: l.code as string, label: l.label }))}
        />
      </View>

      <Group>
        <Row icon={Crown} title={t('profile.plan')} hint={t('profile.planFree')} />
        <View className="mx-4 h-px bg-border" />
        <Row icon={EyeOff} title={t('profile.privacy')} hint={t('profile.privacyHint')} />
        <View className="mx-4 h-px bg-border" />
        <Row icon={UsersRound} title={t('profile.family')} hint={t('profile.familyHint')} />
      </Group>

      <Group>
        <Row icon={PauseCircle} title={t('profile.pause')} />
        <View className="mx-4 h-px bg-border" />
        <Row icon={LifeBuoy} title={t('profile.help')} />
        <View className="mx-4 h-px bg-border" />
        <Row icon={LogOut} title={t('profile.signOut')} danger onPress={() => authClient.signOut()} />
      </Group>
    </Screen>
  );
}

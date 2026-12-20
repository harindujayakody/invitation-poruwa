import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { router } from 'expo-router';
import { LockKeyhole } from 'lucide-react-native';
import { View } from 'react-native';

// What a guest sees on screens that need an account.
export function SignInPrompt({ title, body, action }: { title: string; body: string; action: string }) {
  return (
    <View className="items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-card p-6">
      <Icon as={LockKeyhole} size={24} className="text-primary" />
      <Text variant="h3" className="text-center">
        {title}
      </Text>
      <Text variant="muted" className="text-center">
        {body}
      </Text>
      <Button className="h-12 rounded-full px-6" onPress={() => router.push('/sign-in')}>
        <Text>{action}</Text>
      </Button>
    </View>
  );
}

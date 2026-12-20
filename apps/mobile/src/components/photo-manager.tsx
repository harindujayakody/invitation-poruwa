import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/lib/people';
import { pickAndUpload, type Photo } from '@/lib/photos';
import { MAX_PHOTOS } from '@suba/shared';
import { ImagePlus, X } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';

// My photos on the profile form: add up to MAX_PHOTOS, remove any. They stay private until I share them in a chat.
export function PhotoManager() {
  const { t } = useTranslation();
  const { data, reload } = useApi<{ photos: Photo[] }>('/photos');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const photos = data?.photos ?? [];

  const add = async () => {
    setError(null);
    setBusy(true);
    try {
      if (await pickAndUpload()) reload();
    } catch (e) {
      setError(t(`photos.errors.${e instanceof ApiError && ['too_large', 'too_many', 'storage_not_configured'].includes(e.code) ? e.code : 'failed'}`, { max: MAX_PHOTOS }));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    await api(`/photos/${id}`, { method: 'DELETE' }).catch(() => null);
    reload();
  };

  return (
    <View className="gap-3">
      <Text variant="h3">{t('photos.title')}</Text>
      <Text variant="muted">{t('photos.hint', { max: MAX_PHOTOS })}</Text>
      <View className="flex-row flex-wrap gap-3">
        {photos.map((p) => (
          <View key={p.id} className="h-28 w-24 overflow-hidden rounded-xl bg-muted">
            {p.url && <Image source={{ uri: p.url }} className="h-full w-full" accessibilityIgnoresInvertColors />}
            <Pressable
              onPress={() => remove(p.id)}
              accessibilityRole="button"
              accessibilityLabel={t('photos.remove')}
              hitSlop={8}
              className="absolute right-1 top-1 h-7 w-7 items-center justify-center rounded-full bg-black/60"
            >
              <Icon as={X} size={14} className="text-white" />
            </Pressable>
          </View>
        ))}
        {photos.length < MAX_PHOTOS && (
          <Pressable
            onPress={add}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={t('photos.add')}
            className="h-28 w-24 items-center justify-center gap-1 rounded-xl border border-dashed border-border bg-card"
          >
            {busy ? <ActivityIndicator /> : <Icon as={ImagePlus} size={22} className="text-primary" />}
            <Text className="text-xs font-body-medium text-primary">{t('photos.add')}</Text>
          </Pressable>
        )}
      </View>
      {error && <Text className="text-sm text-destructive">{error}</Text>}
    </View>
  );
}

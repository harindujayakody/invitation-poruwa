import type { Photo } from '@/lib/photos';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, View } from 'react-native';

// Someone's photos, swiped sideways, for the owner, staff, or a chat partner after both have shared.
export function PhotoGallery({ photos, name, className }: { photos: Photo[]; name: string; className?: string }) {
  const { t } = useTranslation();
  return (
    <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} className={cn('rounded-xl', className)} contentContainerClassName="gap-2">
      {photos.map((p, i) =>
        p.url ? (
          <Image
            key={p.id}
            source={{ uri: p.url }}
            accessibilityLabel={t('photos.of', { name, n: i + 1, count: photos.length })}
            className="aspect-[4/5] w-72 rounded-xl bg-muted sm:w-80"
          />
        ) : (
          <View key={p.id} className="aspect-[4/5] w-72 rounded-xl bg-muted" />
        ),
      )}
    </ScrollView>
  );
}

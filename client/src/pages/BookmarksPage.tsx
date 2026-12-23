import { useQuery } from '@tanstack/react-query';
import { Bookmark } from 'lucide-react';
import { api } from '@/services/api';
import { ContentItem } from '@/types';
import { Card } from '@/components/ui/Card';
import { ContentCard } from '@/components/media/ContentCard';

export function BookmarksPage() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['bookmarks'],
    queryFn: async () => (await api.get('/content/bookmarks')).data,
  });

  const items: ContentItem[] = data?.items || [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Bookmark className="h-6 w-6 text-primary" />
          Bookmarks
        </h1>
        <p className="text-sm text-muted-foreground">
          Quick access to your saved lectures, images, and revision notes.
        </p>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <Card key={n} className="h-48 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-12 text-center text-sm text-muted-foreground">
          No bookmarked materials yet. Click the bookmark icon on any study material to save it here.
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <ContentCard key={item._id} item={item} onDeleted={() => refetch()} />
          ))}
        </div>
      )}
    </div>
  );
}

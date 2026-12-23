import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Grid,
  List,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { ContentItem, Subject } from '@/types';
import { formatBytes, formatDate } from '@/utils/format';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ContentCard } from '@/components/media/ContentCard';

interface MaterialsLibraryPageProps {
  title: string;
  fixedMediaType?: 'video' | 'image' | 'pdf' | 'document' | 'presentation' | 'documents';
  myUploadsOnly?: boolean;
  sharedOnly?: boolean;
}

export function MaterialsLibraryPage({
  title,
  fixedMediaType,
  myUploadsOnly = false,
  sharedOnly = false,
}: MaterialsLibraryPageProps) {
  const [searchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [mediaType, setMediaType] = useState<string>(fixedMediaType || 'all');
  const [subjectId, setSubjectId] = useState('');
  const [sort, setSort] = useState('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Image lightbox state
  const [lightboxItem, setLightboxItem] = useState<ContentItem | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setMediaType(fixedMediaType || 'all');
  }, [fixedMediaType]);

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects'],
    queryFn: async () => (await api.get('/subjects')).data,
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['materials', q, mediaType, subjectId, sort, myUploadsOnly, sharedOnly],
    queryFn: async () => {
      const params: Record<string, string> = { sort };
      if (q.trim()) params.q = q.trim();
      if (mediaType && mediaType !== 'all') params.mediaType = mediaType;
      if (subjectId) params.subjectId = subjectId;
      if (myUploadsOnly) params.myUploads = 'true';
      if (sharedOnly) params.shared = 'true';
      const res = await api.get('/content', { params });
      return res.data;
    },
  });

  const items: ContentItem[] = data?.items || [];
  const imageItems = items.filter((i) => i.mediaType === 'image');

  const openImageLightbox = async (item: ContentItem) => {
    setLightboxItem(item);
    setZoom(1);
    setLightboxUrl(null);
    try {
      const res = await api.get(`/content/${item._id}/playback-url`);
      setLightboxUrl(res.data.url);
    } catch {
      toast.error('Failed to load image preview.');
    }
  };

  const navigateLightbox = (dir: 1 | -1) => {
    if (!lightboxItem || imageItems.length === 0) return;
    const idx = imageItems.findIndex((i) => i._id === lightboxItem._id);
    if (idx === -1) return;
    const nextIdx = (idx + dir + imageItems.length) % imageItems.length;
    openImageLightbox(imageItems[nextIdx]);
  };

  const handleDownloadLightbox = async () => {
    if (!lightboxItem) return;
    try {
      const res = await api.get(`/content/${lightboxItem._id}/download-url`);
      const a = document.createElement('a');
      a.href = res.data.url;
      a.download = res.data.fileName;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Download unauthorized.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">
            {data?.total ?? 0} authorized study materials available
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={viewMode === 'grid' ? 'default' : 'outline'}
            size="icon"
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
          >
            <Grid className="h-4 w-4" />
          </Button>
          <Button
            variant={viewMode === 'list' ? 'default' : 'outline'}
            size="icon"
            onClick={() => setViewMode('list')}
            aria-label="List view"
          >
            <List className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search title, tags, uploader..."
              className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm"
            />
          </div>

          {!fixedMediaType && (
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="all">All File Types</option>
              <option value="video">Videos</option>
              <option value="image">Medical Images</option>
              <option value="pdf">PDF Notes</option>
              <option value="presentation">Presentations</option>
              <option value="document">Documents</option>
            </select>
          )}

          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="">All Subjects</option>
            {(subjectsData?.subjects || []).map((s: Subject) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="recent">Recently Uploaded</option>
            <option value="most_viewed">Most Viewed</option>
            <option value="most_downloaded">Most Downloaded</option>
            <option value="title">Title (A–Z)</option>
          </select>
        </div>
      </Card>

      {/* Content Grid / List */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Card key={n} className="h-64 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-12 text-center text-sm text-muted-foreground">
          No matching study materials found.
        </Card>
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <ContentCard
              key={item._id}
              item={item}
              viewMode="grid"
              onDeleted={() => refetch()}
              onImagePreview={openImageLightbox}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <ContentCard
              key={item._id}
              item={item}
              viewMode="list"
              onDeleted={() => refetch()}
              onImagePreview={openImageLightbox}
            />
          ))}
        </div>
      )}

      {/* Image Lightbox Modal */}
      {lightboxItem && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold">{lightboxItem.title}</h3>
              <p className="text-xs text-slate-400">
                Uploaded by @{lightboxItem.uploaderUsername} • {formatBytes(lightboxItem.fileSizeBytes)} •{' '}
                {formatDate(lightboxItem.createdAt)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="icon" variant="ghost" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span className="text-xs w-12 text-center">{Math.round(zoom * 100)}%</span>
              <Button size="icon" variant="ghost" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
                <ZoomIn className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="secondary" onClick={handleDownloadLightbox}>
                <Download className="h-4 w-4" />
                Download
              </Button>
              <Button size="icon" variant="ghost" onClick={() => setLightboxItem(null)}>
                <X className="h-5 w-5" />
              </Button>
            </div>
          </div>

          <div className="relative flex flex-1 items-center justify-center overflow-auto p-6">
            {imageItems.length > 1 && (
              <button
                onClick={() => navigateLightbox(-1)}
                className="absolute left-4 rounded-full bg-black/60 p-2 hover:bg-black/80"
                aria-label="Previous image"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}

            {lightboxUrl ? (
              <img
                src={lightboxUrl}
                alt={lightboxItem.title}
                style={{ transform: `scale(${zoom})`, transition: 'transform 0.15s ease' }}
                className="max-h-full max-w-full object-contain rounded"
              />
            ) : (
              <div className="text-sm text-slate-400">Loading image...</div>
            )}

            {imageItems.length > 1 && (
              <button
                onClick={() => navigateLightbox(1)}
                className="absolute right-4 rounded-full bg-black/60 p-2 hover:bg-black/80"
                aria-label="Next image"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

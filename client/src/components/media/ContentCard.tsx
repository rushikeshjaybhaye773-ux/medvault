import { Link } from 'react-router-dom';
import {
  Bookmark,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Presentation,
  Trash2,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/services/api';
import { ContentItem } from '@/types';
import { formatBytes, formatDate, formatDuration } from '@/utils/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface ContentCardProps {
  item: ContentItem;
  viewMode?: 'grid' | 'list';
  onDeleted?: () => void;
  onImagePreview?: (item: ContentItem) => void;
}

export function getMediaLink(item: ContentItem): string {
  if (item.mediaType === 'video') return `/videos/${item._id}`;
  if (item.mediaType === 'image') return `/images?preview=${item._id}`;
  return `/documents/${item._id}`;
}

export function MediaIcon({ type }: { type: ContentItem['mediaType'] }) {
  switch (type) {
    case 'video':
      return <Video className="h-5 w-5 text-blue-500" />;
    case 'image':
      return <ImageIcon className="h-5 w-5 text-cyan-500" />;
    case 'presentation':
      return <Presentation className="h-5 w-5 text-amber-500" />;
    default:
      return <FileText className="h-5 w-5 text-emerald-500" />;
  }
}

export function ContentCard({ item, viewMode = 'grid', onDeleted, onImagePreview }: ContentCardProps) {
  const { user, isAdmin, can } = useAuth();

  const canDownload =
    isAdmin ||
    (item.mediaType === 'video' && can('canDownloadVideos')) ||
    (item.mediaType === 'image' && can('canDownloadImages')) ||
    (['pdf', 'document', 'presentation'].includes(item.mediaType) && can('canDownloadDocuments'));

  const isOwner = item.uploadedBy === user?.id;
  const canDelete = isAdmin || (isOwner && can('canDeleteOwnUploads'));

  const handleDownload = async () => {
    try {
      const res = await api.get(`/content/${item._id}/download-url`);
      const { url, fileName, downloadHistoryId } = res.data;
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || item.originalFileName;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
      api.post(`/content/downloads/${downloadHistoryId}/confirm`).catch(() => {});
      toast.success(`Downloading ${item.title}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Download failed or unauthorized.');
    }
  };

  const handleBookmark = async () => {
    try {
      const res = await api.post(`/content/${item._id}/bookmark`);
      toast.success(res.data.bookmarked ? 'Added to bookmarks' : 'Removed from bookmarks');
    } catch {
      toast.error('Failed to update bookmark');
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${item.title}" permanently?`)) return;
    try {
      await api.delete(`/content/${item._id}`);
      toast.success('Material deleted');
      onDeleted?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Delete failed');
    }
  };

  const subjectName = typeof item.subjectId === 'object' ? item.subjectId?.name : 'Subject';

  if (viewMode === 'list') {
    return (
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 transition-shadow hover:shadow-md">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <MediaIcon type={item.mediaType} />
          </div>
          <div className="min-w-0">
            {item.mediaType === 'image' && onImagePreview ? (
              <button
                onClick={() => onImagePreview(item)}
                className="truncate text-left text-sm font-semibold hover:text-primary"
              >
                {item.title}
              </button>
            ) : (
              <Link
                to={getMediaLink(item)}
                className="block truncate text-sm font-semibold hover:text-primary"
              >
                {item.title}
              </Link>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mt-0.5">
              <span>{subjectName}</span>
              <span>•</span>
              <span>{formatBytes(item.fileSizeBytes)}</span>
              <span>•</span>
              <span>@{item.uploaderUsername}</span>
              <span>•</span>
              <span>{formatDate(item.createdAt)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Badge variant={item.status === 'published' ? 'success' : 'warning'}>{item.status}</Badge>
          <Button variant="ghost" size="icon" onClick={handleBookmark} title="Bookmark">
            <Bookmark className="h-4 w-4" />
          </Button>
          {canDownload && (
            <Button variant="outline" size="sm" onClick={handleDownload}>
              <Download className="h-3.5 w-3.5" />
              Download
            </Button>
          )}
          {canDelete && (
            <Button variant="ghost" size="icon" onClick={handleDelete} title="Delete">
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          )}
        </div>
      </Card>
    );
  }

  return (
    <Card className="group flex flex-col justify-between overflow-hidden transition-all hover:border-primary/40 hover:shadow-md">
      <div>
        <div className="relative flex h-36 items-center justify-center bg-muted/60 p-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-card shadow-sm">
            <MediaIcon type={item.mediaType} />
          </div>
          <div className="absolute left-3 top-3">
            <Badge variant="secondary" className="uppercase text-[10px]">
              {item.extension.replace('.', '') || item.mediaType}
            </Badge>
          </div>
          {item.durationSeconds ? (
            <span className="absolute bottom-2.5 right-2.5 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white">
              {formatDuration(item.durationSeconds)}
            </span>
          ) : null}
        </div>

        <div className="p-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            {item.mediaType === 'image' && onImagePreview ? (
              <button
                onClick={() => onImagePreview(item)}
                className="line-clamp-2 text-left text-sm font-semibold leading-snug hover:text-primary"
              >
                {item.title}
              </button>
            ) : (
              <Link
                to={getMediaLink(item)}
                className="line-clamp-2 text-sm font-semibold leading-snug hover:text-primary"
              >
                {item.title}
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Badge variant="outline" className="text-[10px]">
              {subjectName}
            </Badge>
            {item.status !== 'published' && (
              <Badge variant="warning" className="text-[10px]">
                {item.status}
              </Badge>
            )}
          </div>

          <p className="line-clamp-2 text-xs text-muted-foreground">
            {item.description || `Uploaded by @${item.uploaderUsername}`}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
        <div className="flex items-center gap-3">
          <span>{formatBytes(item.fileSizeBytes)}</span>
          <span className="inline-flex items-center gap-1">
            <Eye className="h-3 w-3" /> {item.viewCount}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handleBookmark}>
            <Bookmark className="h-3.5 w-3.5" />
          </Button>
          {canDownload && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-primary"
              onClick={handleDownload}
              title="Download"
            >
              <Download className="h-3.5 w-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive"
              onClick={handleDelete}
              title="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

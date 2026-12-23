import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { Bookmark, Download, FileText, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { ContentItem } from '@/types';
import { formatBytes, formatDate } from '@/utils/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export function PdfViewerPage() {
  const { id } = useParams();
  const [docUrl, setDocUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(100);

  const { data, isLoading } = useQuery({
    queryKey: ['doc-detail', id],
    queryFn: async () => (await api.get(`/content/${id}`)).data,
  });

  const content: ContentItem | undefined = data?.content;
  const capabilities = data?.capabilities || {};

  useEffect(() => {
    if (!id || !content) return;
    if (content.mediaType === 'pdf' || content.extension === '.txt') {
      api
        .get(`/content/${id}/playback-url`)
        .then((res) => setDocUrl(res.data.url))
        .catch(() => toast.error('Unable to load document preview.'));
    }
  }, [id, content]);

  const handleDownload = async () => {
    try {
      const res = await api.get(`/content/${id}/download-url`);
      const a = document.createElement('a');
      a.href = res.data.url;
      a.download = res.data.fileName;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Download failed.');
    }
  };

  const handleBookmark = async () => {
    const res = await api.post(`/content/${id}/bookmark`);
    toast.success(res.data.bookmarked ? 'Bookmarked' : 'Bookmark removed');
  };

  if (isLoading) return <div className="p-8 text-sm text-muted-foreground">Loading document...</div>;
  if (!content) return <div className="p-8 text-sm text-destructive">Document not found.</div>;

  const isPreviewable = content.mediaType === 'pdf' || content.extension === '.txt';

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-bold">{content.title}</h1>
            <Badge variant="outline" className="uppercase">
              {content.extension.replace('.', '')}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Uploaded by @{content.uploaderUsername} • {formatBytes(content.fileSizeBytes)} •{' '}
            {formatDate(content.createdAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPreviewable && (
            <>
              <Button variant="outline" size="icon" onClick={() => setZoom((z) => Math.max(60, z - 20))}>
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span className="text-xs w-12 text-center">{zoom}%</span>
              <Button variant="outline" size="icon" onClick={() => setZoom((z) => Math.min(200, z + 20))}>
                <ZoomIn className="h-4 w-4" />
              </Button>
              {docUrl && (
                <Button variant="outline" size="sm" onClick={() => window.open(docUrl, '_blank')}>
                  <Maximize2 className="h-4 w-4" />
                  Full Screen
                </Button>
              )}
            </>
          )}
          <Button variant="outline" size="sm" onClick={handleBookmark}>
            <Bookmark className="h-4 w-4" />
            Bookmark
          </Button>
          {capabilities.canDownload && (
            <Button size="sm" onClick={handleDownload}>
              <Download className="h-4 w-4" />
              Download
            </Button>
          )}
        </div>
      </Card>

      {isPreviewable && docUrl ? (
        <Card className="overflow-hidden bg-muted/30">
          <iframe
            src={`${docUrl}#zoom=${zoom}`}
            title={content.title}
            sandbox="allow-same-origin allow-scripts"
            className="h-[78vh] w-full border-0"
          />
        </Card>
      ) : (
        <Card className="p-12 text-center space-y-4">
          <FileText className="mx-auto h-12 w-12 text-muted-foreground" />
          <div>
            <h2 className="text-base font-semibold">Preview Not Available for {content.extension.toUpperCase()}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              For security, Office documents (DOCX / PPTX) are not executed in the browser. Download
              the original file to view it locally.
            </p>
          </div>
          {capabilities.canDownload && (
            <Button onClick={handleDownload}>
              <Download className="h-4 w-4" />
              Download {content.originalFileName}
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}

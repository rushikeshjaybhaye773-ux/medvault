import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { api } from '@/services/api';
import { formatBytes, formatDateTime } from '@/utils/format';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';

export function DownloadHistoryPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['download-history'],
    queryFn: async () => (await api.get('/content/downloads/history')).data,
  });

  const history = data?.history || [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Download className="h-6 w-6 text-primary" />
          Download History
        </h1>
        <p className="text-sm text-muted-foreground">
          Authorized download requests and confirmed downloads for your account.
        </p>
      </div>

      <Card className="overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-sm text-muted-foreground">Loading history...</div>
        ) : history.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            You haven&apos;t downloaded any files yet.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">File Title</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Requested At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {history.map((h: any) => (
                <tr key={h._id} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-medium">{h.contentTitle}</td>
                  <td className="px-4 py-3 uppercase text-xs text-muted-foreground">{h.mediaType}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatBytes(h.fileSizeBytes)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={h.status === 'confirmed_completed' ? 'success' : 'secondary'}>
                      {h.status === 'confirmed_completed' ? 'Confirmed' : 'Authorized'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDateTime(h.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

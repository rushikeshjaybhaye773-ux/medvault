import { useQuery } from '@tanstack/react-query';
import { HardDrive, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { formatBytes } from '@/utils/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';

export function AdminStoragePage() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-storage'],
    queryFn: async () => (await api.get('/admin/storage')).data,
  });

  const handleCleanup = async () => {
    const res = await api.post('/admin/storage/cleanup');
    toast.success(`Cleaned ${res.data.cleanedSessions} stale upload sessions`);
    refetch();
  };

  const handleOrphanScan = async () => {
    const res = await api.get('/admin/storage/orphans');
    toast.info(`Scanned ${res.data.totalObjects} objects. Found ${res.data.orphanedCount} orphaned.`);
  };

  if (isLoading) return <div className="p-8 text-sm text-muted-foreground">Loading storage...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <HardDrive className="h-6 w-6 text-primary" />
            Storage Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Active storage driver:{' '}
            <Badge variant="outline" className="uppercase">
              {data?.driver === 'r2' ? 'Cloudflare R2 (Private)' : 'Local Dev Fallback'}
            </Badge>
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleOrphanScan}>
            <Search className="h-4 w-4" />
            Detect Orphans
          </Button>
          <Button size="sm" onClick={handleCleanup}>
            <RefreshCw className="h-4 w-4" />
            Cleanup Stale Uploads
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs text-muted-foreground">Total Quota</p>
          <p className="mt-1 text-xl font-bold">{formatBytes(data?.totalQuotaBytes || 0)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-muted-foreground">Used Storage</p>
          <p className="mt-1 text-xl font-bold text-primary">
            {formatBytes(data?.usedBytes || 0)} ({data?.usagePercent || 0}%)
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-muted-foreground">Available Storage</p>
          <p className="mt-1 text-xl font-bold text-emerald-500">
            {formatBytes(data?.availableBytes || 0)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-muted-foreground">Videos / Images / Docs</p>
          <p className="mt-1 text-xs font-medium space-x-2">
            <span>{formatBytes(data?.videoBytes || 0)}</span>
            <span>•</span>
            <span>{formatBytes(data?.imageBytes || 0)}</span>
            <span>•</span>
            <span>{formatBytes(data?.documentBytes || 0)}</span>
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Storage Usage per User</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(data?.userStorage || []).map((u: any) => {
            const pct =
              u.storageQuotaBytes > 0
                ? Math.min(100, Math.round((u.usedStorageBytes / u.storageQuotaBytes) * 100))
                : 0;
            return (
              <div key={u._id} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium">
                    {u.fullName} (@{u.username})
                  </span>
                  <span className="text-muted-foreground">
                    {formatBytes(u.usedStorageBytes)} / {formatBytes(u.storageQuotaBytes)} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

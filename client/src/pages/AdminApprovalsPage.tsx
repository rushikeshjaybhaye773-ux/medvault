import { useQuery } from '@tanstack/react-query';
import { Check, CheckSquare, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { formatBytes, formatDateTime } from '@/utils/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export function AdminApprovalsPage() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-approvals'],
    queryFn: async () => (await api.get('/admin/approvals')).data,
  });

  const items = data?.items || [];

  const handleApprove = async (id: string) => {
    await api.post(`/admin/approvals/${id}/approve`);
    toast.success('Upload approved and published');
    refetch();
  };

  const handleReject = async (id: string) => {
    const reason = window.prompt('Rejection reason:') || 'Did not meet review criteria.';
    await api.post(`/admin/approvals/${id}/reject`, { reason });
    toast.success('Upload rejected');
    refetch();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <CheckSquare className="h-6 w-6 text-primary" />
          Upload Approvals
        </h1>
        <p className="text-sm text-muted-foreground">
          Review student-submitted study materials awaiting moderation.
        </p>
      </div>

      {isLoading ? (
        <Card className="p-8 text-sm text-muted-foreground">Loading queue...</Card>
      ) : items.length === 0 ? (
        <Card className="p-12 text-center text-sm text-muted-foreground">
          No pending uploads right now.
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item: any) => (
            <Card key={item._id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-sm">{item.title}</h3>
                  <Badge variant="warning" className="uppercase text-[10px]">
                    {item.mediaType}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Uploaded by @{item.uploaderUsername} • {formatBytes(item.fileSizeBytes)} •{' '}
                  {formatDateTime(item.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={() => handleApprove(item._id)}>
                  <Check className="h-4 w-4" />
                  Approve
                </Button>
                <Button size="sm" variant="destructive" onClick={() => handleReject(item._id)}>
                  <X className="h-4 w-4" />
                  Reject
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

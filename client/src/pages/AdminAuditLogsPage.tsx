import { useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { api } from '@/services/api';
import { formatDateTime } from '@/utils/format';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';

export function AdminAuditLogsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => (await api.get('/admin/audit-logs?limit=100')).data,
  });

  const logs = data?.logs || [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Activity className="h-6 w-6 text-primary" />
          Audit Logs
        </h1>
        <p className="text-sm text-muted-foreground">
          Security and administrative event history across MedVault.
        </p>
      </div>

      <Card className="overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-sm text-muted-foreground">Loading audit logs...</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">IP Address</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.map((log: any) => (
                <tr key={log._id} className="hover:bg-muted/20">
                  <td className="px-4 py-2.5 text-muted-foreground">{formatDateTime(log.createdAt)}</td>
                  <td className="px-4 py-2.5 font-medium">@{log.actorUsername}</td>
                  <td className="px-4 py-2.5 font-mono">{log.action}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{log.targetType}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{log.ipAddress}</td>
                  <td className="px-4 py-2.5">
                    <Badge
                      variant={
                        log.status === 'success'
                          ? 'success'
                          : log.status === 'denied'
                          ? 'warning'
                          : 'destructive'
                      }
                    >
                      {log.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

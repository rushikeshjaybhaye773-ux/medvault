import { useQuery } from '@tanstack/react-query';
import { HardDrive, LogOut, Shield, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/services/api';
import { formatBytes, formatDate, formatDateTime } from '@/utils/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';

export function ProfilePage() {
  const { user } = useAuth();

  const { data: sessionsData, refetch } = useQuery({
    queryKey: ['my-sessions'],
    queryFn: async () => (await api.get('/auth/sessions')).data,
  });

  const revokeSession = async (id: string) => {
    await api.delete(`/auth/sessions/${id}`);
    toast.success('Session revoked');
    refetch();
  };

  if (!user) return null;

  const quotaPct =
    user.storageQuotaBytes > 0
      ? Math.min(100, Math.round((user.usedStorageBytes / user.storageQuotaBytes) * 100))
      : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary text-2xl font-bold">
          {user.fullName.charAt(0).toUpperCase()}
        </div>
        <div>
          <h1 className="text-2xl font-bold">{user.fullName}</h1>
          <p className="text-sm text-muted-foreground">
            @{user.username} • {user.email}
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <Badge className="uppercase">{user.role.replace('_', ' ')}</Badge>
            <Badge variant={user.status === 'active' ? 'success' : 'destructive'}>{user.status}</Badge>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserIcon className="h-4 w-4 text-primary" />
              Account Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Role</span>
              <span className="font-medium capitalize">{user.role.replace('_', ' ')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Access Expires</span>
              <span className="font-medium">
                {user.accessExpiresAt ? formatDate(user.accessExpiresAt) : 'Lifetime Access'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Last Login</span>
              <span className="font-medium">{formatDateTime(user.lastLoginAt)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-primary" />
              Personal Storage Quota
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Used</span>
              <span className="font-medium">
                {formatBytes(user.usedStorageBytes)} / {formatBytes(user.storageQuotaBytes)} ({quotaPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${quotaPct}%` }} />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Active Sessions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {(sessionsData?.sessions || []).map((s: any) => (
            <div
              key={s._id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
            >
              <div>
                <p className="font-medium">
                  {s.ipAddress} {s.isCurrent && <Badge variant="success" className="ml-1.5">Current</Badge>}
                </p>
                <p className="text-muted-foreground truncate max-w-md">{s.userAgent}</p>
              </div>
              {!s.isCurrent && (
                <Button variant="outline" size="sm" onClick={() => revokeSession(s._id)}>
                  <LogOut className="h-3.5 w-3.5" />
                  Revoke
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

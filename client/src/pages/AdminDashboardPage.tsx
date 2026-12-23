import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  CheckSquare,
  Download,
  Eye,
  FileText,
  HardDrive,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api } from '@/services/api';
import { formatBytes } from '@/utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';

export function AdminDashboardPage() {
  const { data } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: async () => (await api.get('/admin/analytics')).data,
  });

  const summary = data?.summary || {};
  const storage = data?.storage || {};

  const quickLinks = [
    { to: '/admin/users', title: 'User Management', desc: 'Create accounts, reset passwords, manage quotas', icon: Users },
    { to: '/admin/access', title: 'Access Management', desc: 'Configure granular RBAC permissions & grants', icon: ShieldCheck },
    { to: '/admin/approvals', title: 'Upload Approvals', desc: 'Approve or reject pending student uploads', icon: CheckSquare },
    { to: '/admin/storage', title: 'Storage Management', desc: 'Monitor R2 capacity, clean up orphaned files', icon: HardDrive },
    { to: '/admin/analytics', title: 'Analytics & Reports', desc: 'View trends, top content, and usage charts', icon: BarChart3 },
    { to: '/admin/audit-logs', title: 'Audit Logs', desc: 'Inspect security events and download records', icon: Activity },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Shield className="h-6 w-6 text-primary" />
          Admin Control Center
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage users, permissions, approvals, storage quotas, and platform security.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Total Users</p>
          <p className="mt-1 text-2xl font-bold">{summary.totalUsers ?? '—'}</p>
          <p className="text-xs text-emerald-500 mt-1">{summary.activeUsers ?? 0} active</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Total Files</p>
          <p className="mt-1 text-2xl font-bold flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            {summary.totalFiles ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Total Views</p>
          <p className="mt-1 text-2xl font-bold flex items-center gap-2">
            <Eye className="h-5 w-5 text-cyan-500" />
            {summary.totalViews ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Authorized Downloads</p>
          <p className="mt-1 text-2xl font-bold flex items-center gap-2">
            <Download className="h-5 w-5 text-emerald-500" />
            {summary.totalDownloadRequests ?? '—'}
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Platform Storage Capacity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">
              {formatBytes(storage.usedBytes || 0)} used of {formatBytes(storage.totalQuotaBytes || 10737418240)}
            </span>
            <span className="font-semibold">{storage.usagePercent ?? 0}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full transition-all ${
                (storage.usagePercent || 0) >= 90
                  ? 'bg-destructive'
                  : (storage.usagePercent || 0) >= 75
                  ? 'bg-amber-500'
                  : 'bg-primary'
              }`}
              style={{ width: `${Math.min(100, storage.usagePercent || 0)}%` }}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {quickLinks.map((link) => {
          const Icon = link.icon;
          return (
            <Link key={link.to} to={link.to}>
              <Card className="h-full p-5 transition-all hover:border-primary/40 hover:shadow-md">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm">{link.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{link.desc}</p>
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

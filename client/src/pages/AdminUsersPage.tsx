import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ban, CheckCircle, KeyRound, LogOut, Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { User } from '@/types';
import { formatBytes, formatDate } from '@/utils/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export function AdminUsersPage() {
  const { isSuperAdmin } = useAuth();
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    username: '',
    email: '',
    fullName: '',
    role: 'student',
    storageQuotaGB: 1,
  });
  const [tempPwdBanner, setTempPwdBanner] = useState<string | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await api.get('/admin/users')).data,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/admin/users', {
        username: form.username,
        email: form.email,
        fullName: form.fullName,
        role: form.role,
        storageQuotaBytes: form.storageQuotaGB * 1024 * 1024 * 1024,
      });
      setTempPwdBanner(
        `User @${res.data.user.username} created! Temporary password: ${res.data.temporaryPassword}`
      );
      toast.success('User account created');
      setShowCreate(false);
      setForm({ username: '', email: '', fullName: '', role: 'student', storageQuotaGB: 1 });
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to create user');
    }
  };

  const toggleStatus = async (u: User) => {
    const nextStatus = u.status === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/admin/users/${u._id || u.id}`, { status: nextStatus });
      toast.success(`User @${u.username} is now ${nextStatus}`);
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Action failed');
    }
  };

  const resetPassword = async (u: User) => {
    try {
      const res = await api.post(`/admin/users/${u._id || u.id}/reset-password`, {});
      setTempPwdBanner(
        `Password reset for @${u.username}. New temporary password: ${res.data.temporaryPassword}`
      );
      toast.success('Temporary password generated');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Reset failed');
    }
  };

  const revokeSessions = async (u: User) => {
    await api.post(`/admin/users/${u._id || u.id}/revoke-sessions`);
    toast.success(`Revoked all active sessions for @${u.username}`);
  };

  const deleteUser = async (u: User) => {
    if (!window.confirm(`Delete @${u.username}? Their shared content will be retained under admin ownership.`)) return;
    try {
      await api.delete(`/admin/users/${u._id || u.id}`, { data: { retainContent: true } });
      toast.success('User deleted safely');
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Delete failed');
    }
  };

  const users: User[] = data?.users || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Users className="h-6 w-6 text-primary" />
            User Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Create invite-only accounts, reset passwords, manage quotas, and suspend users.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowCreate(!showCreate)}>
          <UserPlus className="h-4 w-4" />
          Create User
        </Button>
      </div>

      {tempPwdBanner && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300">
          <span className="font-mono">{tempPwdBanner}</span>
          <Button size="sm" variant="ghost" onClick={() => setTempPwdBanner(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {showCreate && (
        <Card className="p-5">
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input
              required
              placeholder="Username (e.g., dr.patel)"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
            />
            <input
              required
              type="email"
              placeholder="Email address"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
            />
            <input
              required
              placeholder="Full Name"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
            />
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="student">Authorized Student / Contributor</option>
              {isSuperAdmin && <option value="admin">Admin – Portal Manager</option>}
            </select>
            <input
              type="number"
              min={1}
              max={500}
              value={form.storageQuotaGB}
              onChange={(e) => setForm({ ...form, storageQuotaGB: Number(e.target.value) })}
              placeholder="Quota (GB)"
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
            />
            <Button type="submit" size="sm">
              Generate Account & Temp Password
            </Button>
          </form>
        </Card>
      )}

      <Card className="overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-sm text-muted-foreground">Loading users...</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Storage</th>
                <th className="px-4 py-3">Uploads / DLs</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => (
                <tr key={u._id || u.id} className="hover:bg-muted/20">
                  <td className="px-4 py-3">
                    <div className="font-medium">{u.fullName}</div>
                    <div className="text-xs text-muted-foreground">
                      @{u.username} • {u.email}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="outline" className="uppercase text-[10px]">
                      {u.role.replace('_', ' ')}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={u.status === 'active' ? 'success' : 'destructive'}>
                      {u.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {formatBytes(u.usedStorageBytes)} / {formatBytes(u.storageQuotaBytes)}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {u.uploadedFileCount || 0} / {u.downloadCount || 0}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {u.accessExpiresAt ? formatDate(u.accessExpiresAt) : 'Lifetime'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => resetPassword(u)} title="Reset Password">
                        <KeyRound className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => revokeSessions(u)} title="Revoke Sessions">
                        <LogOut className="h-4 w-4" />
                      </Button>
                      {u.role !== 'super_admin' && (
                        <>
                          <Button variant="ghost" size="icon" onClick={() => toggleStatus(u)} title="Suspend / Activate">
                            {u.status === 'active' ? (
                              <Ban className="h-4 w-4 text-amber-500" />
                            ) : (
                              <CheckCircle className="h-4 w-4 text-emerald-500" />
                            )}
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => deleteUser(u)} title="Delete User">
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </>
                      )}
                    </div>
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

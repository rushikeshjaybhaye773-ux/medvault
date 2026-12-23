import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { User, UserPermissions } from '@/types';
import { Card } from '@/components/ui/Card';

const PERM_KEYS: Array<{ key: keyof UserPermissions; label: string }> = [
  { key: 'canViewVideos', label: 'View Videos' },
  { key: 'canUploadVideos', label: 'Upload Videos' },
  { key: 'canDownloadVideos', label: 'Download Videos' },
  { key: 'canViewImages', label: 'View Images' },
  { key: 'canUploadImages', label: 'Upload Images' },
  { key: 'canDownloadImages', label: 'Download Images' },
  { key: 'canViewDocuments', label: 'View PDFs/Docs' },
  { key: 'canUploadDocuments', label: 'Upload PDFs/Docs' },
  { key: 'canDownloadDocuments', label: 'Download PDFs/Docs' },
  { key: 'canCreateFolders', label: 'Create Folders' },
  { key: 'canEditOwnUploads', label: 'Edit Own Uploads' },
  { key: 'canDeleteOwnUploads', label: 'Delete Own Uploads' },
  { key: 'canShareContent', label: 'Share Content' },
];

export function AdminAccessPage() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await api.get('/admin/users')).data,
  });

  const students: User[] = (data?.users || []).filter((u: User) => u.role === 'student');

  const togglePermission = async (user: User, key: keyof UserPermissions) => {
    const nextVal = !user.permissions?.[key];
    try {
      await api.patch(`/admin/users/${user._id || user.id}`, {
        permissions: { [key]: nextVal },
      });
      toast.success(`Updated ${key} for @${user.username}`);
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to update permission');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-primary" />
          Granular Access Management
        </h1>
        <p className="text-sm text-muted-foreground">
          Toggle individual student permissions with deny-by-default backend enforcement.
        </p>
      </div>

      {isLoading ? (
        <Card className="p-8 text-sm text-muted-foreground">Loading users...</Card>
      ) : students.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No student accounts created yet. Create a student account in User Management first.
        </Card>
      ) : (
        <div className="space-y-4">
          {students.map((student) => (
            <Card key={student._id || student.id} className="p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold">
                  {student.fullName}{' '}
                  <span className="text-xs font-normal text-muted-foreground">
                    @{student.username}
                  </span>
                </h3>
                <p className="text-xs text-muted-foreground">{student.email}</p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {PERM_KEYS.map(({ key, label }) => {
                  const enabled = Boolean(student.permissions?.[key]);
                  return (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                        enabled
                          ? 'border-primary/40 bg-primary/10 text-primary'
                          : 'border-border text-muted-foreground'
                      }`}
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => togglePermission(student, key)}
                        className="h-4 w-4 accent-blue-600"
                      />
                    </label>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

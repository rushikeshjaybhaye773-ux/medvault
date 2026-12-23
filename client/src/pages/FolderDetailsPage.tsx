import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, Edit2, Folder, FolderPlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/services/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ContentCard } from '@/components/media/ContentCard';

export function FolderDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin, can } = useAuth();
  const [subName, setSubName] = useState('');
  const [showNew, setShowNew] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['folder-details', id],
    queryFn: async () => (await api.get(`/subjects/folders/${id}`)).data,
  });

  const { data: contentData, refetch: refetchContent } = useQuery({
    queryKey: ['folder-content', id],
    queryFn: async () => (await api.get('/content', { params: { folderId: id } })).data,
  });

  if (isLoading) return <div className="p-8 text-sm text-muted-foreground">Loading folder...</div>;

  const folder = data?.folder;
  const breadcrumbs = data?.breadcrumbs || [];
  const subfolders = data?.subfolders || [];
  const items = contentData?.items || [];
  const subjectObj = typeof folder?.subjectId === 'object' ? folder.subjectId : null;
  const canManage = isAdmin || folder?.createdBy === user?.id;

  const handleCreateSubfolder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/subjects/folders', {
        name: subName,
        subjectId: subjectObj?._id || folder.subjectId,
        parentFolderId: id,
      });
      toast.success('Subfolder created');
      setSubName('');
      setShowNew(false);
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to create subfolder');
    }
  };

  const handleRename = async () => {
    const next = window.prompt('Rename folder:', folder.name);
    if (!next || next === folder.name) return;
    try {
      await api.patch(`/subjects/folders/${id}`, { name: next });
      toast.success('Folder renamed');
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Rename failed');
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete empty folder "${folder.name}"?`)) return;
    try {
      await api.delete(`/subjects/folders/${id}`);
      toast.success('Folder deleted');
      navigate(subjectObj ? `/subjects/${subjectObj._id}` : '/subjects');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Cannot delete folder');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <Link to="/subjects" className="hover:text-foreground">
          Subjects
        </Link>
        {subjectObj && (
          <>
            <ChevronRight className="h-3.5 w-3.5" />
            <Link to={`/subjects/${subjectObj._id}`} className="hover:text-foreground">
              {subjectObj.name}
            </Link>
          </>
        )}
        {breadcrumbs.map((b: any) => (
          <React.Fragment key={b._id}>
            <ChevronRight className="h-3.5 w-3.5" />
            <Link to={`/folders/${b._id}`} className="hover:text-foreground font-medium text-foreground">
              {b.name}
            </Link>
          </React.Fragment>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
          <Folder className="h-6 w-6 text-primary" />
          {folder?.name}
        </h1>

        <div className="flex items-center gap-2">
          {(isAdmin || can('canCreateFolders')) && (
            <Button size="sm" variant="outline" onClick={() => setShowNew(!showNew)}>
              <FolderPlus className="h-4 w-4" />
              New Subfolder
            </Button>
          )}
          {canManage && (
            <>
              <Button size="sm" variant="outline" onClick={handleRename}>
                <Edit2 className="h-4 w-4" />
                Rename
              </Button>
              <Button size="sm" variant="destructive" onClick={handleDelete}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </div>

      {showNew && (
        <Card className="p-4">
          <form onSubmit={handleCreateSubfolder} className="flex gap-3">
            <input
              type="text"
              required
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="Subfolder name"
              className="h-9 flex-1 rounded-lg border border-input bg-background px-3 text-sm"
            />
            <Button type="submit" size="sm">
              Create
            </Button>
          </form>
        </Card>
      )}

      {subfolders.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {subfolders.map((sf: any) => (
            <Link key={sf._id} to={`/folders/${sf._id}`}>
              <Card className="flex items-center gap-3 p-4 hover:border-primary/40">
                <Folder className="h-5 w-5 text-primary" />
                <span className="truncate text-sm font-medium">{sf.name}</span>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((item: any) => (
          <ContentCard key={item._id} item={item} onDeleted={() => refetchContent()} />
        ))}
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ChevronRight, Folder, FolderPlus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/services/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ContentCard } from '@/components/media/ContentCard';

export function SubjectDetailsPage() {
  const { id } = useParams();
  const { isAdmin, can } = useAuth();
  const [folderName, setFolderName] = useState('');
  const [showFolderForm, setShowFolderForm] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['subject-details', id],
    queryFn: async () => (await api.get(`/subjects/${id}`)).data,
  });

  const { data: contentData, refetch: refetchContent } = useQuery({
    queryKey: ['subject-content', id],
    queryFn: async () => (await api.get('/content', { params: { subjectId: id } })).data,
  });

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/subjects/folders', { name: folderName, subjectId: id });
      toast.success('Folder created');
      setFolderName('');
      setShowFolderForm(false);
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to create folder');
    }
  };

  if (isLoading) return <div className="p-8 text-sm text-muted-foreground">Loading subject...</div>;

  const subject = data?.subject;
  const folders = data?.folders || [];
  const items = contentData?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Link to="/subjects" className="hover:text-foreground">
          Subjects
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-medium text-foreground">{subject?.name}</span>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{subject?.name}</h1>
          <p className="text-sm text-muted-foreground">{subject?.description}</p>
        </div>
        {(isAdmin || can('canCreateFolders')) && (
          <Button size="sm" onClick={() => setShowFolderForm(!showFolderForm)}>
            <FolderPlus className="h-4 w-4" />
            New Folder
          </Button>
        )}
      </div>

      {showFolderForm && (
        <Card className="p-4">
          <form onSubmit={handleCreateFolder} className="flex gap-3">
            <input
              type="text"
              required
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder="Folder name (e.g., ECG Case Studies)"
              className="h-9 flex-1 rounded-lg border border-input bg-background px-3 text-sm"
            />
            <Button type="submit" size="sm">
              Create
            </Button>
          </form>
        </Card>
      )}

      {folders.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Folders
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {folders.map((f: any) => (
              <Link key={f._id} to={`/folders/${f._id}`}>
                <Card className="flex items-center gap-3 p-4 transition-colors hover:border-primary/40 hover:bg-accent/40">
                  <Folder className="h-5 w-5 text-primary" />
                  <span className="truncate text-sm font-medium">{f.name}</span>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Study Materials ({items.length})
        </h2>
        {items.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            No study materials in this subject yet.
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((item: any) => (
              <ContentCard key={item._id} item={item} onDeleted={() => refetchContent()} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

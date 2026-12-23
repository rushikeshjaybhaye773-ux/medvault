import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bookmark,
  BookOpen,
  Download,
  FileText,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  PlayCircle,
  Upload,
  Video,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/services/api';
import { formatBytes, formatDate } from '@/utils/format';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { ContentCard } from '@/components/media/ContentCard';

export function DashboardPage() {
  const { user, isAdmin, can } = useAuth();
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: async () => {
      const res = await api.get('/content/dashboard/summary');
      return res.data;
    },
  });

  const counts = data?.counts || { videos: 0, images: 0, documents: 0, subjects: 0, completedVideos: 0 };
  const storage = data?.storage || { usedBytes: 0, totalQuotaBytes: 10737418240, usagePercent: 0 };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome back, {user?.fullName}
          </h1>
          <p className="text-sm text-muted-foreground">
            Learn, Share, Collaborate Securely — Your private MD study workspace.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(isAdmin || can('canUploadVideos')) && (
            <Button size="sm" onClick={() => navigate('/upload?type=video')}>
              <Video className="h-4 w-4" />
              Upload Video
            </Button>
          )}
          {(isAdmin || can('canUploadImages')) && (
            <Button size="sm" variant="outline" onClick={() => navigate('/upload?type=image')}>
              <ImageIcon className="h-4 w-4" />
              Upload Images
            </Button>
          )}
          {(isAdmin || can('canUploadDocuments')) && (
            <Button size="sm" variant="outline" onClick={() => navigate('/upload?type=pdf')}>
              <FileText className="h-4 w-4" />
              Upload PDF
            </Button>
          )}
          {(isAdmin || can('canCreateFolders')) && (
            <Button size="sm" variant="outline" onClick={() => navigate('/subjects')}>
              <FolderPlus className="h-4 w-4" />
              Subjects & Folders
            </Button>
          )}
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Available Videos</p>
              <p className="mt-1 text-2xl font-bold">{isLoading ? '—' : counts.videos}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-500">
              <Video className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Medical Images</p>
              <p className="mt-1 text-2xl font-bold">{isLoading ? '—' : counts.images}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-500">
              <ImageIcon className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">PDFs & Notes</p>
              <p className="mt-1 text-2xl font-bold">{isLoading ? '—' : counts.documents}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
              <FileText className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">MD Subjects</p>
              <p className="mt-1 text-2xl font-bold">{isLoading ? '—' : counts.subjects}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-500">
              <BookOpen className="h-5 w-5" />
            </div>
          </div>
        </Card>
      </div>

      {/* Quick Links & Storage */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle>Continue Watching</CardTitle>
            <Link to="/videos" className="text-xs font-medium text-primary hover:underline">
              View Video Library
            </Link>
          </CardHeader>
          <CardContent>
            {data?.continueWatching?.length ? (
              <div className="space-y-3">
                {data.continueWatching.map((wp: any) => {
                  const pct =
                    wp.durationSeconds > 0
                      ? Math.min(100, Math.round((wp.positionSeconds / wp.durationSeconds) * 100))
                      : 0;
                  return (
                    <Link
                      key={wp._id}
                      to={`/videos/${wp.contentId._id}`}
                      className="flex items-center justify-between gap-4 rounded-lg border border-border p-3 hover:bg-accent/50"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayCircle className="h-5 w-5 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{wp.contentId.title}</p>
                          <p className="text-xs text-muted-foreground">{pct}% watched</p>
                        </div>
                      </div>
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
                        <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No in-progress videos yet. Start watching from the Video Library.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-primary" />
              Storage & Progress
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Platform Storage</span>
                <span className="font-medium">
                  {formatBytes(storage.usedBytes)} / {formatBytes(storage.totalQuotaBytes)}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${Math.min(100, storage.usagePercent)}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => navigate('/materials')}>
                <FolderOpen className="h-3.5 w-3.5" />
                Browse Library
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate('/my-uploads')}>
                <Upload className="h-3.5 w-3.5" />
                My Uploads
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate('/downloads')}>
                <Download className="h-3.5 w-3.5" />
                Downloads
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate('/bookmarks')}>
                <Bookmark className="h-3.5 w-3.5" />
                Bookmarks
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Uploads */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent Study Materials</h2>
          <Link to="/materials" className="text-xs font-medium text-primary hover:underline">
            View all
          </Link>
        </div>
        {data?.recentUploads?.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.recentUploads.map((item: any) => (
              <ContentCard key={item._id} item={item} />
            ))}
          </div>
        ) : (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            No study materials uploaded yet.
          </Card>
        )}
      </div>

      {/* Recent Downloads & Bookmarks */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Recently Downloaded</CardTitle>
          </CardHeader>
          <CardContent>
            {data?.recentDownloads?.length ? (
              <ul className="space-y-2 text-sm">
                {data.recentDownloads.map((d: any) => (
                  <li key={d._id} className="flex items-center justify-between border-b border-border pb-2 last:border-0">
                    <span className="truncate font-medium">{d.contentTitle}</span>
                    <span className="text-xs text-muted-foreground">{formatDate(d.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No recent downloads.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Bookmarked Materials</CardTitle>
          </CardHeader>
          <CardContent>
            {data?.bookmarks?.length ? (
              <ul className="space-y-2 text-sm">
                {data.bookmarks.map((b: any) => (
                  <li key={b._id} className="flex items-center justify-between border-b border-border pb-2 last:border-0">
                    <span className="truncate font-medium">{b.title}</span>
                    <span className="text-xs uppercase text-muted-foreground">{b.mediaType}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No bookmarks saved yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

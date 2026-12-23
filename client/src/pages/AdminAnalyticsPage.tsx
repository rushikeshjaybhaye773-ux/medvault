import { useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/services/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';

export function AdminAnalyticsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: async () => (await api.get('/admin/analytics')).data,
  });

  if (isLoading) return <div className="p-8 text-sm text-muted-foreground">Loading analytics...</div>;

  const daily = data?.dailyUploads || [];
  const topViewed = data?.topViewed || [];
  const topDownloaded = data?.topDownloaded || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <BarChart3 className="h-6 w-6 text-primary" />
          Platform Analytics
        </h1>
        <p className="text-sm text-muted-foreground">
          Upload activity, video views, and authorized download metrics.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Daily Upload Trend</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          {daily.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              No upload data yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="_id" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="uploads" fill="#3B82F6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Most Viewed Content</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {topViewed.length === 0 ? (
              <p className="text-muted-foreground">No view data yet.</p>
            ) : (
              topViewed.map((item: any) => (
                <div key={item._id} className="flex justify-between border-b border-border pb-2 last:border-0">
                  <span className="truncate font-medium">{item.title}</span>
                  <span className="text-xs text-muted-foreground">{item.viewCount} views</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Most Downloaded Content</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {topDownloaded.length === 0 ? (
              <p className="text-muted-foreground">No download data yet.</p>
            ) : (
              topDownloaded.map((item: any) => (
                <div key={item._id} className="flex justify-between border-b border-border pb-2 last:border-0">
                  <span className="truncate font-medium">{item.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {item.downloadRequestCount} requests
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

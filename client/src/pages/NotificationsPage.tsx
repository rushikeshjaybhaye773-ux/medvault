import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { NotificationItem } from '@/types';
import { formatDateTime } from '@/utils/format';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications')).data,
  });

  const notifications: NotificationItem[] = data?.notifications || [];

  const markRead = async (id: string) => {
    await api.patch(`/notifications/${id}/read`);
    refetch();
    queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
  };

  const markAllRead = async () => {
    await api.post('/notifications/read-all');
    toast.success('All notifications marked as read');
    refetch();
    queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Bell className="h-6 w-6 text-primary" />
            Notifications
          </h1>
          <p className="text-sm text-muted-foreground">
            {data?.unreadCount || 0} unread alerts
          </p>
        </div>
        {notifications.some((n) => !n.isRead) && (
          <Button variant="outline" size="sm" onClick={markAllRead}>
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </Button>
        )}
      </div>

      {isLoading ? (
        <Card className="p-8 text-sm text-muted-foreground">Loading notifications...</Card>
      ) : notifications.length === 0 ? (
        <Card className="p-12 text-center text-sm text-muted-foreground">
          You&apos;re all caught up! No notifications yet.
        </Card>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <Card
              key={n._id}
              className={`p-4 transition-colors ${!n.isRead ? 'border-primary/40 bg-primary/5' : ''}`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.isRead && <span className="h-2 w-2 rounded-full bg-primary" />}
                    <h3 className="text-sm font-semibold">{n.title}</h3>
                  </div>
                  <p className="text-xs text-muted-foreground">{n.message}</p>
                  <p className="text-[11px] text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {n.link && (
                    <Link to={n.link} className="text-xs font-medium text-primary hover:underline">
                      View
                    </Link>
                  )}
                  {!n.isRead && (
                    <Button variant="ghost" size="sm" onClick={() => markRead(n._id)}>
                      Mark read
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

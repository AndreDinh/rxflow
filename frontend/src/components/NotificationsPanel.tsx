import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../api/client';

interface NotificationRecord {
  id: string;
  channel: string;
  notificationType: string;
  body: string;
  createdAt: string;
}

const TYPE_LABEL: Record<string, string> = {
  cancellation: 'Order cancelled',
  prior_auth_required: 'Prior authorization needed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  refill_reminder: 'Refill reminder',
};

export function NotificationsPanel() {
  const { token } = useAuth();
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ notifications: NotificationRecord[] }>('/notifications', { token })
      .then((res) => setNotifications(res.notifications))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load notifications.'));
  }, [token]);

  if (error) return <p className="text-sm text-clay">{error}</p>;
  if (notifications.length === 0) {
    return (
      <p className="text-sm text-ink/60 border border-dashed border-sage-400 rounded-sm p-6">
        No messages yet. We'll text or email you here if anything changes with an order.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {notifications.map((n) => (
        <li key={n.id} className="border border-sage-400 bg-white rounded-sm p-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-mono uppercase tracking-wide text-amber">
              {TYPE_LABEL[n.notificationType] || n.notificationType}
            </span>
            <span className="text-xs text-ink/40 font-mono">
              {new Date(n.createdAt).toLocaleString()} · {n.channel.toUpperCase()}
            </span>
          </div>
          <p className="text-sm text-ink/80">{n.body}</p>
        </li>
      ))}
    </ul>
  );
}

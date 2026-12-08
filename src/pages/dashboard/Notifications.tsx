import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { tripService } from '@/services/tripService';
import { NotificationItem } from '@/types';
import { formatIndianDateTime } from '@/utils/format';

export const Notifications: React.FC = () => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    tripService
      .listNotifications()
      .then(setItems)
      .finally(() => setLoading(false));
  }, []);

  const unreadCount = items.filter((i) => !i.is_read).length;

  const markRead = async (id: number) => {
    await tripService.markNotificationRead(id);
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const markAll = async () => {
    await tripService.markAllNotificationsRead();
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppNavbar unreadCount={unreadCount} />

      <main className="container" style={{ flex: 1, paddingTop: '2.25rem', paddingBottom: '4rem', maxWidth: '820px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <div>
            <h1 className="h-1" style={{ margin: '0 0 0.25rem' }}>Notifications</h1>
            <p className="text-muted" style={{ margin: 0 }}>Trip updates and itinerary generation status (IST).</p>
          </div>
          {unreadCount > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={markAll}>
              <CheckCheck size={16} /> Mark all read
            </button>
          )}
        </div>

        {loading ? (
          <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
            <p className="text-muted" style={{ margin: 0 }}>Loading notifications...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
            <Bell size={24} style={{ color: 'var(--color-accent)', margin: '0 auto 0.5rem' }} />
            <p className="text-muted" style={{ margin: 0 }}>You are all caught up.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {items.map((n) => (
              <div
                key={n.id}
                className="card"
                style={{
                  padding: '1.125rem 1.25rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem',
                  borderLeft: n.is_read ? '1px solid var(--color-border)' : '4px solid var(--color-accent)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontWeight: 500 }}>{n.title}</span>
                    {!n.is_read && <span className="badge badge-accent">Unread</span>}
                  </div>
                  <p className="text-muted" style={{ margin: '0.25rem 0' }}>{n.message}</p>
                  <div className="text-mono" style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                    {formatIndianDateTime(n.created_at)} IST
                  </div>
                </div>
                {!n.is_read && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => markRead(n.id)}>
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

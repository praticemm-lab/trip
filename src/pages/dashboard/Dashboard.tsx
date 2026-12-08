import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, MapPin, Calendar, ArrowRight, Bell, Compass } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { StatusBanner } from '@/components/common/StatusBanner';
import { useAuth } from '@/features/auth/AuthContext';
import { tripService } from '@/services/tripService';
import { NotificationItem, Trip } from '@/types';
import { INDIA_DESTINATIONS } from '@/utils/destinations';
import { formatIndianDate, formatInr } from '@/utils/format';

export const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'draft' | 'completed'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([tripService.listTrips(), tripService.listNotifications()])
      .then(([t, n]) => {
        setTrips(t);
        setNotifications(n);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const stats = useMemo(() => {
    return {
      total: trips.length,
      upcoming: trips.filter((t) => t.status === 'upcoming').length,
      completed: trips.filter((t) => t.status === 'completed').length,
      totalPlaces: trips.reduce((sum, t) => sum + t.places.length, 0),
    };
  }, [trips]);

  const filteredTrips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trips.filter((t) => {
      const matchStatus = statusFilter === 'all' || t.status === statusFilter;
      const matchQuery =
        !q || t.title.toLowerCase().includes(q) || t.destination.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [trips, search, statusFilter]);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppNavbar unreadCount={unreadCount} />

      <main className="container" style={{ flex: 1, paddingTop: '2.25rem', paddingBottom: '4rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '1rem',
            marginBottom: '2rem',
          }}
        >
          <div>
            <span className="eyebrow">Traveller Workspace · IST (Asia/Kolkata)</span>
            <h1 className="h-1" style={{ margin: '0.35rem 0 0.25rem' }}>
              Welcome back, {user?.full_name?.split(' ')[0] || 'Traveller'}
            </h1>
            <p className="text-muted" style={{ margin: 0 }}>
              Organise your saved places, extract stops from screenshots, and refine day-wise routes.
            </p>
          </div>
          <Link to="/trips/new" className="btn btn-primary">
            <Plus size={17} /> Create new trip
          </Link>
        </div>

        {error && (
          <div style={{ marginBottom: '1.5rem' }}>
            <StatusBanner variant="error">{error}</StatusBanner>
          </div>
        )}

        {/* Stats Row */}
        <div className="grid-4" style={{ marginBottom: '2.25rem' }}>
          {[
            { label: 'Saved Trips', value: stats.total },
            { label: 'Upcoming Journeys', value: stats.upcoming },
            { label: 'Completed Trips', value: stats.completed },
            { label: 'Confirmed Places', value: stats.totalPlaces },
          ].map((s) => (
            <div key={s.label} className="card" style={{ padding: '1.25rem' }}>
              <div className="text-muted" style={{ fontSize: '0.8125rem' }}>{s.label}</div>
              <div className="h-1" style={{ marginTop: '0.35rem', color: 'var(--color-accent)' }}>
                {s.value}
              </div>
            </div>
          ))}
        </div>

        <div className="dashboard-grid">
          {/* Left: Trips List */}
          <section>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.75rem',
                marginBottom: '1rem',
              }}
            >
              <h2 className="h-3" style={{ margin: 0 }}>Your Trips</h2>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={15}
                    style={{
                      position: 'absolute',
                      left: '0.75rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--color-text-secondary)',
                    }}
                  />
                  <input
                    type="search"
                    className="input"
                    placeholder="Filter trips..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{ paddingLeft: '2.2rem', paddingTop: '0.4rem', paddingBottom: '0.4rem', width: '190px' }}
                  />
                </div>
                <select
                  className="select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  style={{ width: 'auto', paddingTop: '0.4rem', paddingBottom: '0.4rem' }}
                >
                  <option value="all">All</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="draft">Drafts</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
                <p className="text-muted" style={{ margin: 0 }}>Loading your trips...</p>
              </div>
            ) : filteredTrips.length === 0 ? (
              <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
                <Compass size={28} style={{ color: 'var(--color-accent)', margin: '0 auto 0.75rem' }} />
                <h3 className="h-3" style={{ margin: '0 0 0.5rem' }}>No trips found</h3>
                <p className="text-muted" style={{ marginBottom: '1.25rem' }}>
                  Start by creating a trip to Jaipur, Kochi, Varanasi, or any Indian destination.
                </p>
                <Link to="/trips/new" className="btn btn-primary btn-sm">
                  Create your first trip
                </Link>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '1rem' }}>
                {filteredTrips.map((trip) => {
                  const progress =
                    trip.itinerary_items.length > 0
                      ? 100
                      : trip.places.length > 0
                        ? 55
                        : 20;
                  return (
                    <article key={trip.id} className="card card-interactive" style={{ padding: '1.25rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                            <h3 className="h-3" style={{ margin: 0 }}>{trip.title}</h3>
                            <span className="badge badge-accent">{trip.status}</span>
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '1rem',
                              fontSize: '0.8125rem',
                              color: 'var(--color-text-secondary)',
                            }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <MapPin size={14} /> {trip.destination}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <Calendar size={14} /> {trip.days} {trip.days === 1 ? 'Day' : 'Days'}
                              {trip.start_date ? ` (${formatIndianDate(trip.start_date)}${trip.end_date ? ` – ${formatIndianDate(trip.end_date)}` : ''})` : ''}
                            </span>
                            {trip.budget_inr ? <span>{formatInr(trip.budget_inr)}</span> : null}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <Link to={`/trips/${trip.id}/planner`} className="btn btn-secondary btn-sm">
                            Planner ({trip.places.length})
                          </Link>
                          <Link to={`/trips/${trip.id}/itinerary`} className="btn btn-primary btn-sm">
                            Itinerary <ArrowRight size={14} />
                          </Link>
                        </div>
                      </div>

                      <div style={{ marginTop: '1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginBottom: '0.35rem' }}>
                          <span>Planning progress</span>
                          <span className="text-mono">{progress}%</span>
                        </div>
                        <div style={{ height: '6px', borderRadius: '9999px', backgroundColor: 'var(--color-bg-secondary)', overflow: 'hidden' }}>
                          <div style={{ width: `${progress}%`, height: '100%', backgroundColor: 'var(--color-accent)', transition: 'width 300ms ease' }} />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right: Recent Activity & Destinations */}
          <aside style={{ display: 'grid', gap: '1.5rem' }}>
            <div className="card" style={{ padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.875rem' }}>
                <h2 className="h-3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Bell size={16} style={{ color: 'var(--color-accent)' }} /> Recent Activity
                </h2>
                <Link to="/notifications" style={{ fontSize: '0.8125rem', color: 'var(--color-accent)' }}>
                  View all
                </Link>
              </div>
              {notifications.length === 0 ? (
                <p className="text-muted" style={{ margin: 0 }}>No recent updates yet.</p>
              ) : (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.75rem' }}>
                  {notifications.slice(0, 3).map((n) => (
                    <li
                      key={n.id}
                      style={{
                        padding: '0.625rem 0.75rem',
                        borderRadius: 'var(--radius-md)',
                        backgroundColor: 'var(--color-bg)',
                        border: '1px solid var(--color-border)',
                      }}
                    >
                      <div style={{ fontSize: '0.8125rem', fontWeight: 500 }}>{n.title}</div>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>{n.message}</div>
                      <div className="text-mono" style={{ fontSize: '0.6875rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
                        {formatIndianDate(n.created_at)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="card" style={{ padding: '1.25rem' }}>
              <h2 className="h-3" style={{ margin: '0 0 0.875rem' }}>Suggested Indian Circuits</h2>
              <div style={{ display: 'grid', gap: '0.625rem' }}>
                {INDIA_DESTINATIONS.slice(0, 3).map((d) => (
                  <Link
                    key={d.id}
                    to={`/trips/new?destination=${encodeURIComponent(d.name)}&days=${d.suggestedDays}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.625rem 0.75rem',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--color-bg)',
                      border: '1px solid var(--color-border)',
                      textDecoration: 'none',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 500, fontSize: '0.875rem' }}>{d.name}</div>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                        {d.state} · {d.suggestedDays} days
                      </div>
                    </div>
                    <span className="text-mono" style={{ fontSize: '0.75rem', color: 'var(--color-accent)' }}>
                      {formatInr(d.estimatedBudgetInr)}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

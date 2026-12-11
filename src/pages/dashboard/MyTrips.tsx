import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Trash2, Edit3, MapPin, Calendar } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { Modal } from '@/components/modals/Modal';
import { StatusBanner } from '@/components/common/StatusBanner';
import { tripService } from '@/services/tripService';
import { Trip, TripStatus } from '@/types';
import { formatInr } from '@/utils/format';

function computeDaysInclusive(startStr: string, endStr: string): number | null {
  if (!startStr || !endStr) return null;
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const sUtc = Date.UTC(sy, sm - 1, sd);
  const eUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((eUtc - sUtc) / 86400000) + 1;
}

export const MyTrips: React.FC = () => {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [tab, setTab] = useState<'all' | TripStatus>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Trip | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [editTarget, setEditTarget] = useState<Trip | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDestination, setEditDestination] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editDays, setEditDays] = useState(3);
  const [editStatus, setEditStatus] = useState<TripStatus>('upcoming');
  const [savingEdit, setSavingEdit] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadTrips = () => {
    setLoading(true);
    tripService
      .listTrips()
      .then(setTrips)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load trips.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTrips();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trips.filter((t) => {
      const matchTab = tab === 'all' || t.status === tab;
      const matchQ =
        !q || t.title.toLowerCase().includes(q) || t.destination.toLowerCase().includes(q);
      return matchTab && matchQ;
    });
  }, [trips, tab, search]);

  const openEdit = (trip: Trip) => {
    setError(null);
    setModalError(null);
    setSuccess(null);
    setEditTarget(trip);
    setEditTitle(trip.title);
    setEditDestination(trip.destination);
    setEditStartDate(trip.start_date || '');
    setEditEndDate(trip.end_date || '');
    setEditDays(trip.days);
    setEditStatus(trip.status);
  };

  const handleEditDateChange = (nextStart: string, nextEnd: string) => {
    setEditStartDate(nextStart);
    setEditEndDate(nextEnd);
    const diff = computeDaysInclusive(nextStart, nextEnd);
    if (diff !== null && diff >= 1 && diff <= 21) {
      setEditDays(diff);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setModalError(null);
    const diff = computeDaysInclusive(editStartDate, editEndDate);
    if (diff !== null && (diff < 1 || diff > 21)) {
      setModalError(diff < 1 ? 'End date cannot be earlier than start date.' : 'Trip duration cannot exceed 21 days.');
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await tripService.updateTrip(editTarget.id, {
        title: editTitle.trim(),
        destination: editDestination.trim(),
        days: diff ?? editDays,
        start_date: editStartDate || null,
        end_date: editEndDate || null,
        status: editStatus,
      });
      setTrips((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setEditTarget(null);
      setSuccess(`Updated "${updated.title}" (${updated.days} days). Excess itinerary days, if any, were trimmed.`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to update trip.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setModalError(null);
    try {
      await tripService.deleteTrip(deleteTarget.id);
      const removedTitle = deleteTarget.title;
      setTrips((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      setDeleteTarget(null);
      setSuccess(`Deleted "${removedTitle}" permanently.`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to delete trip.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppNavbar />

      <main className="container" style={{ flex: 1, paddingTop: '2.25rem', paddingBottom: '4rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.75rem' }}>
          <div>
            <h1 className="h-1" style={{ margin: '0 0 0.25rem' }}>My Trips</h1>
            <p className="text-muted" style={{ margin: 0 }}>Manage upcoming, draft, and completed Indian journeys.</p>
          </div>
          <Link to="/trips/new" className="btn btn-primary">
            <Plus size={17} /> Create trip
          </Link>
        </div>

        {error && (
          <div style={{ marginBottom: '1.25rem' }}>
            <StatusBanner variant="error">{error}</StatusBanner>
          </div>
        )}
        {success && (
          <div style={{ marginBottom: '1.25rem' }}>
            <StatusBanner variant="success">{success}</StatusBanner>
          </div>
        )}

        <div
          className="card"
          style={{
            padding: '1rem 1.25rem',
            marginBottom: '1.5rem',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {([
              { key: 'all', label: 'All Trips' },
              { key: 'upcoming', label: 'Upcoming' },
              { key: 'draft', label: 'Drafts' },
              { key: 'completed', label: 'Past' },
            ] as const).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`btn btn-sm ${tab === item.key ? 'btn-primary' : 'btn-secondary'}`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', width: '260px' }}>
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
              placeholder="Search destination..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: '2.25rem', paddingTop: '0.45rem', paddingBottom: '0.45rem' }}
            />
          </div>
        </div>

        {loading ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <p className="text-muted" style={{ margin: 0 }}>Loading trips...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <h2 className="h-3" style={{ margin: '0 0 0.5rem' }}>No trips in this view</h2>
            <p className="text-muted" style={{ marginBottom: '1.25rem' }}>
              Create a new trip to start adding places and generating your day-wise schedule.
            </p>
            <Link to="/trips/new" className="btn btn-primary btn-sm">Create trip</Link>
          </div>
        ) : (
          <div className="grid-3">
            {filtered.map((trip) => (
              <article key={trip.id} className="card card-interactive" style={{ padding: '1.375rem', display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span className="badge badge-accent">{trip.status}</span>
                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Edit ${trip.title}`}
                      onClick={() => openEdit(trip)}
                      style={{ padding: '0.35rem' }}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Delete ${trip.title}`}
                      onClick={() => {
                        setModalError(null);
                        setDeleteTarget(trip);
                      }}
                      style={{ padding: '0.35rem', color: 'var(--color-error)' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div>
                  <h2 className="h-3" style={{ margin: '0 0 0.35rem' }}>{trip.title}</h2>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.875rem', fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <MapPin size={14} /> {trip.destination}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Calendar size={14} /> {trip.days} {trip.days === 1 ? 'day' : 'days'}
                    </span>
                  </div>
                </div>

                <div className="text-mono" style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
                  {trip.places.length} places · {trip.itinerary_items.length} scheduled stops
                  {trip.budget_inr ? ` · ${formatInr(trip.budget_inr)}` : ''}
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto', paddingTop: '0.5rem' }}>
                  <Link to={`/trips/${trip.id}`} className="btn btn-secondary btn-sm" style={{ flex: 1 }}>
                    Overview
                  </Link>
                  <Link to={`/trips/${trip.id}/planner`} className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                    Open Planner
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <Modal
        open={Boolean(editTarget)}
        title="Edit Trip"
        onClose={() => {
          setEditTarget(null);
          setModalError(null);
        }}
      >
        <form onSubmit={handleSaveEdit} style={{ display: 'grid', gap: '1rem' }}>
          {modalError && <StatusBanner variant="error">{modalError}</StatusBanner>}
          <div className="field-group">
            <label className="field-label" htmlFor="edit-title">Trip title</label>
            <input
              id="edit-title"
              className="input"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              required
            />
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="edit-dest">Destination</label>
            <input
              id="edit-dest"
              className="input"
              value={editDestination}
              onChange={(e) => setEditDestination(e.target.value)}
              required
            />
          </div>
          <div className="grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="edit-start">Start date</label>
              <input
                id="edit-start"
                type="date"
                className="input"
                value={editStartDate}
                onChange={(e) => handleEditDateChange(e.target.value, editEndDate)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="edit-end">End date</label>
              <input
                id="edit-end"
                type="date"
                className="input"
                min={editStartDate || undefined}
                value={editEndDate}
                onChange={(e) => handleEditDateChange(editStartDate, e.target.value)}
              />
            </div>
          </div>
          <div className="grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="edit-days">Days</label>
              <input
                id="edit-days"
                type="number"
                min={1}
                max={21}
                className="input"
                value={editDays}
                disabled={Boolean(editStartDate && editEndDate)}
                onChange={(e) => setEditDays(Number(e.target.value))}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="edit-status">Status</label>
              <select
                id="edit-status"
                className="select"
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as TripStatus)}
              >
                <option value="upcoming">Upcoming</option>
                <option value="draft">Draft</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setEditTarget(null);
                setModalError(null);
              }}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingEdit}>
              {savingEdit ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title="Delete Trip"
        onClose={() => {
          setDeleteTarget(null);
          setModalError(null);
        }}
      >
        {modalError && (
          <div style={{ marginBottom: '0.875rem' }}>
            <StatusBanner variant="error">{modalError}</StatusBanner>
          </div>
        )}
        <p className="text-body" style={{ marginTop: 0 }}>
          Are you sure you want to delete <strong>{deleteTarget?.title}</strong>? All saved places and
          itinerary items for this trip will be permanently removed.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setDeleteTarget(null);
              setModalError(null);
            }}
          >
            Cancel
          </button>
          <button type="button" className="btn btn-danger" disabled={deleting} onClick={handleConfirmDelete}>
            {deleting ? 'Deleting...' : 'Delete trip'}
          </button>
        </div>
      </Modal>
    </div>
  );
};

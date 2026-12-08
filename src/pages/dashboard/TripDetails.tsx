import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Calendar, MapPin, Edit3, Route, Trash2 } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { LeafletMap, MapMarkerPoint } from '@/components/maps/LeafletMap';
import { Modal } from '@/components/modals/Modal';
import { StatusBanner } from '@/components/common/StatusBanner';
import { tripService } from '@/services/tripService';
import { Trip } from '@/types';
import { formatIndianDate, formatInr } from '@/utils/format';

const DEFAULT_INDIA_CENTER: [number, number] = [20.5937, 78.9629];

export const TripDetails: React.FC = () => {
  const { tripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!tripId) return;
    tripService
      .getTrip(Number(tripId))
      .then(setTrip)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load trip details.'))
      .finally(() => setLoading(false));
  }, [tripId]);

  const markers: MapMarkerPoint[] = useMemo(
    () =>
      (trip?.itinerary_items.length ? trip.itinerary_items : trip?.places || [])
        .filter((item) => item.latitude != null && item.longitude != null)
        .map((item, idx) => ({
          id: item.id,
          label: 'title' in item ? item.title : item.name,
          sublabel: item.category,
          latitude: item.latitude!,
          longitude: item.longitude!,
          orderNumber: idx + 1,
          dayNumber: 'day_number' in item ? item.day_number : 1,
        })),
    [trip]
  );

  const handleDelete = async () => {
    if (!trip) return;
    setDeleting(true);
    try {
      await tripService.deleteTrip(trip.id);
      navigate('/trips');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete trip.');
      setDeleting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppNavbar />

      <main className="container" style={{ flex: 1, paddingTop: '2rem', paddingBottom: '4rem' }}>
        {loading ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <p className="text-muted" style={{ margin: 0 }}>Loading trip overview...</p>
          </div>
        ) : error || !trip ? (
          <StatusBanner variant="error">{error || 'Trip not found.'}</StatusBanner>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
              <div>
                <span className="eyebrow">Trip Overview</span>
                <h1 className="h-1" style={{ margin: '0.25rem 0 0.5rem' }}>{trip.title}</h1>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <MapPin size={15} /> {trip.destination}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Calendar size={15} /> {trip.days} {trip.days === 1 ? 'day' : 'days'}
                    {trip.start_date ? ` (${formatIndianDate(trip.start_date)}${trip.end_date ? ` – ${formatIndianDate(trip.end_date)}` : ''})` : ''}
                  </span>
                  {trip.budget_inr ? <span>Budget: {formatInr(trip.budget_inr)}</span> : null}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <Link to={`/trips/${trip.id}/planner`} className="btn btn-secondary">
                  <Edit3 size={16} /> Manage Places
                </Link>
                <Link to={`/trips/${trip.id}/itinerary`} className="btn btn-primary">
                  <Route size={16} /> Edit Itinerary
                </Link>
                <button type="button" className="btn btn-danger" onClick={() => setDeleteOpen(true)}>
                  <Trash2 size={16} /> Delete
                </button>
              </div>
            </div>

            <div className="planner-split">
              <div style={{ display: 'grid', gap: '1.25rem' }}>
                <section className="card" style={{ padding: '1.25rem' }}>
                  <h2 className="h-3" style={{ margin: '0 0 0.75rem' }}>Confirmed Places ({trip.places.length})</h2>
                  {trip.places.length === 0 ? (
                    <p className="text-muted" style={{ margin: 0 }}>No places added yet.</p>
                  ) : (
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
                      {trip.places.map((p) => (
                        <li key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', backgroundColor: 'var(--color-bg)', borderRadius: 'var(--radius-sm)' }}>
                          <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>{p.name}</span>
                          <span className="badge">{p.category}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="card" style={{ padding: '1.25rem' }}>
                  <h2 className="h-3" style={{ margin: '0 0 0.75rem' }}>Day-Wise Schedule</h2>
                  {trip.itinerary_items.length === 0 ? (
                    <p className="text-muted" style={{ margin: 0 }}>Generate an itinerary from the Trip Planner to see your daily schedule.</p>
                  ) : (
                    <div style={{ display: 'grid', gap: '0.75rem' }}>
                      {Array.from({ length: trip.days }, (_, idx) => idx + 1).map((day) => {
                        const dayItems = trip.itinerary_items.filter((i) => i.day_number === day);
                        return (
                          <div key={day} style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--color-bg)' }}>
                            <div className="eyebrow" style={{ marginBottom: '0.4rem' }}>Day {day}</div>
                            {dayItems.length === 0 ? (
                              <div className="text-muted" style={{ fontSize: '0.8125rem' }}>Open day</div>
                            ) : (
                              dayItems.map((it) => (
                                <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', padding: '0.2rem 0' }}>
                                  <span>{it.title}</span>
                                  <span className="text-mono" style={{ color: 'var(--color-text-secondary)' }}>{it.time_slot}</span>
                                </div>
                              ))
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>

              <div className="card" style={{ padding: '0.75rem' }}>
                <LeafletMap
                  center={DEFAULT_INDIA_CENTER}
                  zoom={5}
                  markers={markers}
                  drawRoutesByDay={trip.itinerary_items.length > 0}
                  height="520px"
                />
              </div>
            </div>
          </>
        )}
      </main>

      <Modal open={deleteOpen} title="Delete Trip" onClose={() => setDeleteOpen(false)}>
        <p className="text-body" style={{ marginTop: 0 }}>
          Are you sure you want to permanently delete <strong>{trip?.title}</strong>?
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setDeleteOpen(false)}>Cancel</button>
          <button type="button" className="btn btn-danger" disabled={deleting} onClick={handleDelete}>
            {deleting ? 'Deleting...' : 'Delete trip'}
          </button>
        </div>
      </Modal>
    </div>
  );
};

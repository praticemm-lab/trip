import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, GripVertical, RefreshCw, Save, Trash2, RotateCcw } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { LeafletMap, MapMarkerPoint, getDayColor } from '@/components/maps/LeafletMap';
import { StatusBanner } from '@/components/common/StatusBanner';
import { tripService } from '@/services/tripService';
import { ItineraryItem, Trip } from '@/types';

const DEFAULT_SLOTS = ['09:00 AM', '11:30 AM', '01:30 PM', '04:00 PM', '06:30 PM'];

function normalizeDayOrderAndSlots(list: ItineraryItem[]): ItineraryItem[] {
  const dayCounters = new Map<number, number>();
  return list.map((it, idx) => {
    const count = dayCounters.get(it.day_number) || 0;
    dayCounters.set(it.day_number, count + 1);
    return {
      ...it,
      order_index: idx,
      time_slot: DEFAULT_SLOTS[Math.min(count, DEFAULT_SLOTS.length - 1)],
    };
  });
}

export const ItineraryView: React.FC = () => {
  const { tripId } = useParams<{ tripId: string }>();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [savedItems, setSavedItems] = useState<ItineraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!tripId) return;
    tripService
      .getTrip(Number(tripId))
      .then((data) => {
        setTrip(data);
        setItems(data.itinerary_items);
        setSavedItems(data.itinerary_items);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load itinerary.'))
      .finally(() => setLoading(false));
  }, [tripId]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(items) !== JSON.stringify(savedItems),
    [items, savedItems]
  );

  const mapMarkers: MapMarkerPoint[] = useMemo(() => {
    return items
      .filter((it) => it.latitude && it.longitude)
      .map((it, idx) => ({
        id: it.id || idx,
        label: it.title,
        sublabel: `Day ${it.day_number} · ${it.time_slot}`,
        latitude: it.latitude!,
        longitude: it.longitude!,
        orderNumber: idx + 1,
        dayNumber: it.day_number,
      }));
  }, [items]);

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setItems(normalizeDayOrderAndSlots(next));
  };

  const changeDay = (index: number, nextDay: number) => {
    setItems((prev) =>
      normalizeDayOrderAndSlots(
        prev.map((it, idx) => (idx === index ? { ...it, day_number: nextDay } : it))
      )
    );
  };

  const removeItem = (index: number) => {
    setItems((prev) => normalizeDayOrderAndSlots(prev.filter((_, idx) => idx !== index)));
  };

  const handleDropOn = (targetIdx: number) => {
    if (dragIndex === null || dragIndex === targetIdx) return;
    const next = [...items];
    const [dragged] = next.splice(dragIndex, 1);
    next.splice(targetIdx, 0, dragged);
    setItems(normalizeDayOrderAndSlots(next));
    setDragIndex(null);
  };

  const handleSave = async () => {
    if (!trip) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const payload = items.map((it, idx) => ({
        place_id: it.place_id,
        day_number: it.day_number,
        order_index: idx,
        title: it.title,
        category: it.category,
        time_slot: it.time_slot,
        duration_minutes: it.duration_minutes,
        latitude: it.latitude,
        longitude: it.longitude,
        notes: it.notes,
      }));
      const saved = await tripService.saveItinerary(trip.id, payload);
      setItems(saved);
      setSavedItems(saved);
      setSuccess('Itinerary changes saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save itinerary.');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    if (!trip) return;
    setRegenerating(true);
    setError(null);
    setSuccess(null);
    try {
      const generated = await tripService.generateItinerary(trip.id);
      setItems(generated);
      setSavedItems(generated);
      setSuccess('Generated a fresh day-wise itinerary.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to regenerate itinerary.');
    } finally {
      setRegenerating(false);
    }
  };

  const handleDiscard = () => {
    setItems(savedItems);
    setSuccess(null);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppNavbar />

      {trip && (
        <div style={{ backgroundColor: 'var(--color-bg-secondary)', borderBottom: '1px solid var(--color-border)' }}>
          <div
            className="container"
            style={{
              paddingTop: '1rem',
              paddingBottom: '1rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <div>
              <div className="text-muted" style={{ fontSize: '0.8125rem' }}>
                <Link to="/trips">My Trips</Link> / <Link to={`/trips/${trip.id}/planner`}>{trip.title}</Link> /{' '}
                <span style={{ color: 'var(--color-accent)' }}>Itinerary</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.2rem' }}>
                <h1 className="h-2" style={{ margin: 0 }}>{trip.destination} Itinerary</h1>
                <span className="badge badge-accent text-mono">{trip.days} Days</span>
                {hasUnsavedChanges && <span className="badge badge-warning">Unsaved changes</span>}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleRegenerate}
                disabled={regenerating}
              >
                <RefreshCw size={15} /> {regenerating ? 'Regenerating...' : 'Regenerate'}
              </button>
              {hasUnsavedChanges && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleDiscard}>
                  <RotateCcw size={15} /> Discard
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSave}
                disabled={saving || !hasUnsavedChanges}
              >
                <Save size={15} /> {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="container" style={{ flex: 1, paddingTop: '1.5rem', paddingBottom: '3.5rem' }}>
        {error && (
          <div style={{ marginBottom: '1rem' }}>
            <StatusBanner variant="error">{error}</StatusBanner>
          </div>
        )}
        {success && (
          <div style={{ marginBottom: '1rem' }}>
            <StatusBanner variant="success">{success}</StatusBanner>
          </div>
        )}

        {loading || !trip ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <p className="text-muted" style={{ margin: 0 }}>Loading itinerary...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <h2 className="h-3" style={{ margin: '0 0 0.5rem' }}>No itinerary generated yet</h2>
            <p className="text-muted" style={{ marginBottom: '1.25rem' }}>
              Add places in the Trip Planner and click Generate Itinerary to build your day-wise schedule.
            </p>
            <Link to={`/trips/${trip.id}/planner`} className="btn btn-primary btn-sm">
              Go to Trip Planner
            </Link>
          </div>
        ) : (
          <div className="planner-split">
            {/* Left: Day-wise Editable Cards */}
            <div style={{ display: 'grid', gap: '1.25rem' }}>
              {Array.from({ length: trip.days }, (_, idx) => idx + 1).map((dayNum) => {
                const dayEntries = items
                  .map((it, globalIdx) => ({ it, globalIdx }))
                  .filter(({ it }) => it.day_number === dayNum);

                return (
                  <section key={dayNum} className="card" style={{ overflow: 'hidden' }}>
                    <div
                      style={{
                        padding: '0.875rem 1.125rem',
                        borderBottom: '1px solid var(--color-border)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        backgroundColor: 'var(--color-bg)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                        <span
                          style={{
                            width: '10px',
                            height: '10px',
                            borderRadius: '9999px',
                            backgroundColor: getDayColor(dayNum),
                          }}
                        />
                        <h2 className="h-3" style={{ margin: 0 }}>Day {dayNum}</h2>
                      </div>
                      <span className="text-mono" style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                        {dayEntries.length} {dayEntries.length === 1 ? 'stop' : 'stops'}
                      </span>
                    </div>

                    {dayEntries.length === 0 ? (
                      <div style={{ padding: '1.25rem', color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
                        No stops assigned to Day {dayNum}. Use the day selector on any stop to move it here.
                      </div>
                    ) : (
                      <div>
                        {dayEntries.map(({ it, globalIdx }) => (
                          <div
                            key={`${it.title}-${globalIdx}`}
                            draggable
                            onDragStart={() => setDragIndex(globalIdx)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => handleDropOn(globalIdx)}
                            style={{
                              padding: '0.875rem 1.125rem',
                              borderBottom: '1px solid var(--color-border)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.75rem',
                              backgroundColor: 'var(--color-surface)',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', minWidth: 0 }}>
                              <GripVertical size={16} style={{ color: 'var(--color-text-muted)', cursor: 'grab', flexShrink: 0 }} />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 500, fontSize: '0.9rem' }}>{it.title}</div>
                                <div className="text-mono" style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                                  {it.time_slot} · {it.duration_minutes}m · {it.category}
                                </div>
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                              <select
                                aria-label={`Move ${it.title} to day`}
                                className="select"
                                value={it.day_number}
                                onChange={(e) => changeDay(globalIdx, Number(e.target.value))}
                                style={{ width: 'auto', padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                              >
                                {Array.from({ length: trip.days }, (_, d) => d + 1).map((d) => (
                                  <option key={d} value={d}>Day {d}</option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                aria-label="Move up"
                                onClick={() => moveItem(globalIdx, -1)}
                                style={{ padding: '0.25rem' }}
                              >
                                <ArrowUp size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                aria-label="Move down"
                                onClick={() => moveItem(globalIdx, 1)}
                                style={{ padding: '0.25rem' }}
                              >
                                <ArrowDown size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                aria-label={`Delete ${it.title}`}
                                onClick={() => removeItem(globalIdx)}
                                style={{ padding: '0.25rem', color: 'var(--color-error)' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>

            {/* Right: Multi-Day Route Map */}
            <section className="card" style={{ padding: '0.875rem', position: 'sticky', top: '80px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>Day-Wise Route Map</span>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {Array.from({ length: trip.days }, (_, d) => d + 1).map((d) => (
                    <span
                      key={d}
                      className="text-mono"
                      style={{ fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                    >
                      <span style={{ width: '8px', height: '8px', borderRadius: '9999px', backgroundColor: getDayColor(d) }} />
                      D{d}
                    </span>
                  ))}
                </div>
              </div>
              <LeafletMap
                center={[26.9124, 75.7873]}
                zoom={12}
                markers={mapMarkers}
                drawRoutesByDay
                height="560px"
              />
            </section>
          </div>
        )}
      </main>
    </div>
  );
};

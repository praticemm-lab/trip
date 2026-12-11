import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, ExternalLink, GripVertical, RefreshCw, Save, Trash2, RotateCcw } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { LeafletMap, MapMarkerPoint, getDayColor } from '@/components/maps/LeafletMap';
import { StatusBanner } from '@/components/common/StatusBanner';
import { tripService } from '@/services/tripService';
import { ItineraryItem, Trip } from '@/types';
import { formatIndianDate } from '@/utils/format';
import { buildGoogleMapsDirectionsUrl, buildGoogleMapsPlaceUrl, buildSegmentedGoogleMapsDayUrls } from '@/utils/googleMaps';

function getDayDateLabel(startDate: string | null | undefined, dayNum: number): string | null {
  if (!startDate) return null;
  const parts = startDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + (dayNum - 1)));
  const iso = dt.toISOString().slice(0, 10);
  return formatIndianDate(iso);
}

const DEFAULT_SLOTS = ['09:00 AM', '11:30 AM', '01:30 PM', '04:00 PM', '06:30 PM'];

function normalizeDayOrderAndSlots(list: ItineraryItem[]): ItineraryItem[] {
  const ordered = [...list].sort((a, b) => a.day_number - b.day_number);
  const dayCounters = new Map<number, number>();
  return ordered.map((it) => {
    const count = dayCounters.get(it.day_number) || 0;
    dayCounters.set(it.day_number, count + 1);
    return {
      ...it,
      order_index: count,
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
  const routeRecalcSeqRef = useRef(0);

  const recalculateDayRoutes = async (nextItems: ItineraryItem[], activeTrip: Trip | null) => {
    if (!activeTrip) return;
    const seq = ++routeRecalcSeqRef.current;
    const mode = activeTrip.travel_mode === 'walking' || activeTrip.travel_mode === 'cycling' ? activeTrip.travel_mode : 'driving';
    const updated = [...nextItems];
    let changed = false;

    for (let dayNum = 1; dayNum <= activeTrip.days; dayNum++) {
      const dayIndices = updated
        .map((it, idx) => ({ it, idx }))
        .filter(({ it }) => it.day_number === dayNum && it.latitude != null && it.longitude != null);
      if (dayIndices.length === 0) continue;
      const firstIdx = dayIndices[0].idx;
      if (updated[firstIdx].distance_from_prev_km !== 0 || updated[firstIdx].travel_time_minutes !== 0) {
        updated[firstIdx] = {
          ...updated[firstIdx],
          distance_from_prev_km: 0,
          travel_time_minutes: 0,
          route_mode: dayIndices.length < 2 ? 'none' : updated[firstIdx].route_mode,
        };
        changed = true;
      }
      if (dayIndices.length < 2) continue;

      try {
        const res = await tripService.calculateRoute(
          dayIndices.map(({ it }) => ({ latitude: it.latitude!, longitude: it.longitude!, name: it.title })),
          mode
        );
        if (routeRecalcSeqRef.current !== seq) return;
        res.legs.forEach((leg) => {
          const target = dayIndices[leg.to_index];
          if (target) {
            updated[target.idx] = {
              ...updated[target.idx],
              distance_from_prev_km: leg.distance_km,
              travel_time_minutes: leg.duration_minutes,
              route_mode: leg.mode,
            };
            changed = true;
          }
        });
      } catch {
        // Keep existing leg estimates if routing fails
      }
    }
    if (changed && routeRecalcSeqRef.current === seq) {
      setItems(updated);
    }
  };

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
    const current = items[index];
    if (!current) return;
    let target = index + direction;
    while (target >= 0 && target < items.length && items[target].day_number !== current.day_number) {
      target += direction;
    }
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    const normalized = normalizeDayOrderAndSlots(next);
    setItems(normalized);
    void recalculateDayRoutes(normalized, trip);
  };

  const changeDay = (index: number, nextDay: number) => {
    const normalized = normalizeDayOrderAndSlots(
      items.map((it, idx) => (idx === index ? { ...it, day_number: nextDay } : it))
    );
    setItems(normalized);
    void recalculateDayRoutes(normalized, trip);
  };

  const removeItem = (index: number) => {
    const normalized = normalizeDayOrderAndSlots(items.filter((_, idx) => idx !== index));
    setItems(normalized);
    void recalculateDayRoutes(normalized, trip);
  };

  const handleDropOn = (targetIdx: number) => {
    if (dragIndex === null || dragIndex === targetIdx) {
      setDragIndex(null);
      return;
    }
    const targetDay = items[targetIdx]?.day_number;
    const next = [...items];
    const [dragged] = next.splice(dragIndex, 1);
    const updatedDragged = targetDay != null ? { ...dragged, day_number: targetDay } : dragged;
    const adjustedTarget = dragIndex < targetIdx ? targetIdx - 1 : targetIdx;
    next.splice(adjustedTarget, 0, updatedDragged);
    const normalized = normalizeDayOrderAndSlots(next);
    setItems(normalized);
    setDragIndex(null);
    void recalculateDayRoutes(normalized, trip);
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
      const refreshed = await tripService.getTrip(trip.id);
      setTrip(refreshed);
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
      const refreshed = await tripService.getTrip(trip.id);
      setTrip(refreshed);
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
                <Link to="/trips">My Trips</Link> / <Link to={`/trips/${trip.id}`}>{trip.title}</Link> /{' '}
                <Link to={`/trips/${trip.id}/planner`}>Planner</Link> /{' '}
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

        {loading ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <p className="text-muted" style={{ margin: 0 }}>Loading itinerary...</p>
          </div>
        ) : !trip ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <h2 className="h-3" style={{ margin: '0 0 0.5rem' }}>Trip not found</h2>
            <p className="text-muted" style={{ marginBottom: '1.25rem' }}>
              We could not load this itinerary. Return to your trips list to select another trip.
            </p>
            <Link to="/trips" className="btn btn-primary btn-sm">Back to My Trips</Link>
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
                const dayDate = getDayDateLabel(trip.start_date, dayNum);
                const dayDistanceKm = Number(
                  dayEntries.reduce((acc, { it }) => acc + (it.distance_from_prev_km || 0), 0).toFixed(2)
                );
                const dayTravelMins = dayEntries.reduce((acc, { it }) => acc + (it.travel_time_minutes || 0), 0);
                const mode = trip.travel_mode === 'walking' || trip.travel_mode === 'cycling' ? trip.travel_mode : 'driving';
                const dayStops = [
                  ...(dayNum === 1 && (trip.origin_latitude != null || trip.origin_city)
                    ? [{ latitude: trip.origin_latitude, longitude: trip.origin_longitude, label: trip.origin_city || undefined }]
                    : []),
                  ...dayEntries.map(({ it }) => ({ latitude: it.latitude, longitude: it.longitude, label: it.title })),
                ];
                const dayRouteUrls = buildSegmentedGoogleMapsDayUrls(dayStops, mode);

                return (
                  <section key={dayNum} className="card" style={{ overflow: 'hidden' }}>
                    <div
                      style={{
                        padding: '0.875rem 1.125rem',
                        borderBottom: '1px solid var(--color-border)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                        backgroundColor: 'var(--color-bg)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            width: '10px',
                            height: '10px',
                            borderRadius: '9999px',
                            backgroundColor: getDayColor(dayNum),
                          }}
                        />
                        <h2 className="h-3" style={{ margin: 0 }}>
                          Day {dayNum}{dayDate ? ` · ${dayDate}` : ''}
                        </h2>
                        <span className="text-mono" style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                          {dayEntries.length} {dayEntries.length === 1 ? 'stop' : 'stops'}
                          {dayDistanceKm > 0 ? ` · ${dayDistanceKm} km (${dayTravelMins} min transit)` : ''}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {dayRouteUrls.map((seg) => (
                          <a
                            key={seg.url}
                            href={seg.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                          >
                            <ExternalLink size={13} /> {seg.label}
                          </a>
                        ))}
                      </div>
                    </div>

                    {dayEntries.length === 0 ? (
                      <div style={{ padding: '1.25rem', color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
                        No stops assigned to Day {dayNum}. Use the day selector on any stop to move it here.
                      </div>
                    ) : (
                      <div>
                        {dayEntries.map(({ it, globalIdx }, dayIdx) => {
                          const prevStop = dayIdx > 0 ? dayEntries[dayIdx - 1].it : null;
                          const matchedPlace = trip.places.find((p) => p.id === it.place_id);
                          const legUrl = prevStop
                            ? buildGoogleMapsDirectionsUrl(
                                { latitude: prevStop.latitude, longitude: prevStop.longitude, label: prevStop.title },
                                { latitude: it.latitude, longitude: it.longitude, label: it.title },
                                [],
                                mode
                              )
                            : dayNum === 1 && (trip.origin_latitude != null || trip.origin_city)
                              ? buildGoogleMapsDirectionsUrl(
                                  { latitude: trip.origin_latitude, longitude: trip.origin_longitude, label: trip.origin_city || undefined },
                                  { latitude: it.latitude, longitude: it.longitude, label: it.title },
                                  [],
                                  mode
                                )
                              : buildGoogleMapsPlaceUrl({ latitude: it.latitude, longitude: it.longitude, label: it.title });
                          return (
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
                                  {it.distance_from_prev_km && it.distance_from_prev_km > 0
                                    ? ` · ${it.distance_from_prev_km} km (${it.travel_time_minutes || 0} min ${it.route_mode === 'road' ? 'road' : 'est.'})`
                                    : ''}
                                </div>
                                {(matchedPlace?.neighborhood || it.notes) && (
                                  <div className="text-muted" style={{ fontSize: '0.75rem', marginTop: '0.15rem' }}>
                                    {matchedPlace?.neighborhood || it.notes}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                              <a
                                href={legUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-ghost btn-sm"
                                title="Directions in Google Maps"
                                style={{ padding: '0.25rem 0.4rem', fontSize: '0.75rem' }}
                              >
                                <ExternalLink size={13} />
                              </a>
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
                                disabled={dayIdx === 0}
                                onClick={() => moveItem(globalIdx, -1)}
                                style={{ padding: '0.25rem' }}
                              >
                                <ArrowUp size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                aria-label="Move down"
                                disabled={dayIdx === dayEntries.length - 1}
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
                          );
                        })}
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
                center={[trip.destination_latitude ?? 26.9124, trip.destination_longitude ?? 75.7873]}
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

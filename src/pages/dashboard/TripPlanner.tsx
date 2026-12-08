import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapPin, Plus, Route, Trash2 } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { StatusBanner } from '@/components/common/StatusBanner';
import { tripService } from '@/services/tripService';
import { PlaceCategory, Trip } from '@/types';
import { formatInr } from '@/utils/format';

const FILTER_CATEGORIES: Array<'All' | PlaceCategory> = ['All', 'Landmark', 'Food', 'Museum', 'Nature', 'Market'];

export const TripPlanner: React.FC = () => {
  const { tripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const [placeName, setPlaceName] = useState('');
  const [placeCategory, setPlaceCategory] = useState<PlaceCategory>('Landmark');
  const [activeCategory, setActiveCategory] = useState<'All' | PlaceCategory>('All');
  const [adding, setAdding] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!tripId) return;
    setLoading(true);
    tripService
      .getTrip(Number(tripId))
      .then(setTrip)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load trip.'))
      .finally(() => setLoading(false));
  }, [tripId]);

  const filteredPlaces = useMemo(() => {
    if (!trip) return [];
    if (activeCategory === 'All') return trip.places;
    return trip.places.filter((p) => p.category === activeCategory);
  }, [trip, activeCategory]);

  const handleAddPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trip || !placeName.trim()) return;
    setError(null);
    setWarning(null);

    const duplicate = trip.places.some(
      (p) => p.name.trim().toLowerCase() === placeName.trim().toLowerCase()
    );
    if (duplicate) {
      setWarning(`"${placeName.trim()}" is already in your confirmed places list.`);
      return;
    }

    setAdding(true);
    try {
      const added = await tripService.addPlace(trip.id, {
        name: placeName.trim(),
        category: placeCategory,
        source: 'manual',
      });
      setTrip({ ...trip, places: [...trip.places, added] });
      setPlaceName('');
    } catch (err) {
      setWarning(err instanceof Error ? err.message : 'Unable to add place.');
    } finally {
      setAdding(false);
    }
  };

  const handleRemovePlace = async (placeId: number) => {
    if (!trip) return;
    try {
      await tripService.removePlace(trip.id, placeId);
      setTrip({ ...trip, places: trip.places.filter((p) => p.id !== placeId) });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove place.');
    }
  };

  const handleGenerateItinerary = async () => {
    if (!trip) return;
    if (trip.places.length === 0) {
      setWarning('Add at least one place before generating a day-wise itinerary.');
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      await tripService.generateItinerary(trip.id);
      navigate(`/trips/${trip.id}/itinerary`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate itinerary.');
    } finally {
      setGenerating(false);
    }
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
                <Link to="/trips">My Trips</Link> / {trip.title} / <span style={{ color: 'var(--color-accent)' }}>Trip Planner</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', marginTop: '0.2rem', flexWrap: 'wrap' }}>
                <h1 className="h-2" style={{ margin: 0 }}>{trip.title}</h1>
                <span className="text-mono" style={{ color: 'var(--color-text-secondary)' }}>
                  {trip.destination} · {trip.days} {trip.days === 1 ? 'Day' : 'Days'}
                  {trip.budget_inr ? ` · ${formatInr(trip.budget_inr)}` : ''}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Link to={`/trips/${trip.id}/itinerary`} className="btn btn-secondary">
                View Itinerary
              </Link>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleGenerateItinerary}
                disabled={generating}
              >
                <Route size={17} /> {generating ? 'Generating itinerary...' : 'Generate itinerary'}
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="container" style={{ flex: 1, paddingTop: '1.5rem', paddingBottom: '3.5rem', maxWidth: '880px' }}>
        {error && (
          <div style={{ marginBottom: '1rem' }}>
            <StatusBanner variant="error">{error}</StatusBanner>
          </div>
        )}
        {warning && (
          <div style={{ marginBottom: '1rem' }}>
            <StatusBanner variant="warning">{warning}</StatusBanner>
          </div>
        )}

        {loading || !trip ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <p className="text-muted" style={{ margin: 0 }}>Loading Trip Planner...</p>
          </div>
        ) : (
          <section className="card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '1.25rem', borderBottom: '1px solid var(--color-border)', display: 'grid', gap: '0.875rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 className="h-3" style={{ margin: 0 }}>Confirmed Places</h2>
                <span className="text-mono" style={{ color: 'var(--color-accent)' }}>
                  {filteredPlaces.length} {filteredPlaces.length === 1 ? 'PLACE' : 'PLACES'}
                </span>
              </div>

              <form onSubmit={handleAddPlace} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="input"
                  placeholder={`Add a place in ${trip.destination}...`}
                  value={placeName}
                  onChange={(e) => setPlaceName(e.target.value)}
                  style={{ flex: '1 1 240px' }}
                />
                <select
                  className="select"
                  value={placeCategory}
                  onChange={(e) => setPlaceCategory(e.target.value as PlaceCategory)}
                  style={{ width: '135px' }}
                >
                  <option value="Landmark">Landmark</option>
                  <option value="Food">Food</option>
                  <option value="Museum">Museum</option>
                  <option value="Nature">Nature</option>
                  <option value="Market">Market</option>
                </select>
                <button type="submit" className="btn btn-primary btn-sm" disabled={adding}>
                  <Plus size={16} /> Add
                </button>
              </form>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.375rem' }}>
                {FILTER_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`btn btn-sm ${activeCategory === cat ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ padding: '0.28rem 0.65rem', fontSize: '0.75rem' }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredPlaces.length === 0 ? (
              <div style={{ padding: '2.5rem 1.25rem', textAlign: 'center' }}>
                <MapPin size={24} style={{ color: 'var(--color-accent)', margin: '0 auto 0.5rem' }} />
                {trip.places.length > 0 && activeCategory !== 'All' ? (
                  <>
                    <p className="text-muted" style={{ margin: '0 0 0.75rem' }}>
                      No places in the <strong>{activeCategory}</strong> category yet.
                    </p>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setActiveCategory('All')}
                    >
                      Show all {trip.places.length} places
                    </button>
                  </>
                ) : (
                  <p className="text-muted" style={{ margin: 0 }}>
                    No places yet. Add landmarks, restaurants, or museums above to generate your itinerary.
                  </p>
                )}
              </div>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {filteredPlaces.map((place, idx) => (
                  <li
                    key={place.id}
                    style={{
                      padding: '0.875rem 1.25rem',
                      borderBottom: '1px solid var(--color-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                      <span
                        className="text-mono"
                        style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '9999px',
                          backgroundColor: 'var(--color-accent)',
                          color: '#FFFFFF',
                          fontSize: '0.75rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {idx + 1}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 500, fontSize: '0.9rem' }}>{place.name}</div>
                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                          {place.category}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Remove ${place.name}`}
                      onClick={() => void handleRemovePlace(place.id)}
                      style={{ padding: '0.35rem', color: 'var(--color-error)' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
};

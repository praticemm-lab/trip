import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, MapPin, LocateFixed, Search, Navigation, RefreshCw, ExternalLink } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { LeafletMap, MapMarkerPoint } from '@/components/maps/LeafletMap';
import { StatusBanner } from '@/components/common/StatusBanner';
import { tripService } from '@/services/tripService';
import { LocationSearchItem, NearbyPlaceItem, PlaceCategory, Trip } from '@/types';
import { buildGoogleMapsPlaceUrl } from '@/utils/googleMaps';

const NEARBY_CATEGORIES = [
  'All', 'Landmark', 'Food', 'Museum', 'Nature', 'Market',
  'Fuel', 'Hotel', 'Hospital', 'Pharmacy', 'ATM', 'Parking',
] as const;

function toTripPlaceCategory(cat: string): PlaceCategory {
  if (cat === 'Food' || cat === 'Restaurant') return 'Food';
  if (cat === 'Museum') return 'Museum';
  if (cat === 'Nature') return 'Nature';
  if (cat === 'Market') return 'Market';
  return 'Landmark';
}

export const NearbyPlaces: React.FC = () => {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<number | ''>('');

  const [permissionState, setPermissionState] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [origin, setOrigin] = useState<{ lat: number; lon: number; label: string } | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(15);
  const [category, setCategory] = useState<string>('All');

  const [manualQuery, setManualQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationSearchItem[]>([]);
  const [searchingLocation, setSearchingLocation] = useState(false);

  const [nearbyPlaces, setNearbyPlaces] = useState<NearbyPlaceItem[]>([]);
  const [providerLabel, setProviderLabel] = useState<string>('');
  const [googleConfigured, setGoogleConfigured] = useState<boolean>(false);
  const [loadingNearby, setLoadingNearby] = useState(false);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [addingPlaceId, setAddingPlaceId] = useState<string | null>(null);
  const nearbySeqRef = useRef(0);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    tripService
      .listTrips()
      .then((data) => {
        setTrips(data);
        if (data.length > 0) setSelectedTripId(data[0].id);
      })
      .catch(() => {});
  }, []);

  const loadNearbyForCoords = async (lat: number, lon: number, rad: number, cat: string) => {
    const seq = ++nearbySeqRef.current;
    setLoadingNearby(true);
    setError(null);
    setSelectedPlaceId(null);
    try {
      const res = await tripService.findNearbyPlaces(lat, lon, rad, cat);
      if (nearbySeqRef.current !== seq) return;
      setNearbyPlaces(res.places);
      setProviderLabel(res.provider);
      setGoogleConfigured(res.google_places_configured);
    } catch (err) {
      if (nearbySeqRef.current !== seq) return;
      setNearbyPlaces([]);
      setError(err instanceof Error ? err.message : 'Unable to fetch nearby places.');
    } finally {
      if (nearbySeqRef.current === seq) {
        setLoadingNearby(false);
      }
    }
  };

  useEffect(() => {
    if (!origin) return;
    void loadNearbyForCoords(origin.lat, origin.lon, radiusKm, category);
  }, [origin, radiusKm, category]);

  const handleRequestLocation = () => {
    setError(null);
    setMessage(null);
    if (!navigator.geolocation) {
      setPermissionState('denied');
      setError('Geolocation is not supported by your browser. Please search your city or locality manually.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        setPermissionState('granted');
        setNearbyPlaces([]);
        setSelectedPlaceId(null);
        setOrigin({
          lat,
          lon,
          label: 'Detected Location',
        });
        try {
          const rev = await tripService.reverseGeocode(lat, lon);
          const niceLabel = [rev.locality, rev.city, rev.state].filter(Boolean).join(', ') || rev.display_name;
          setOrigin({ lat, lon, label: niceLabel });
          if (!rev.within_india) {
            setError('Your current GPS coordinates appear outside India. You can search any Indian city below.');
          }
        } catch {
          // Keep coordinates if reverse geocoding fails
        }
      },
      (geoErr) => {
        setPermissionState('denied');
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError('Location permission was denied. Enter your Indian city or neighbourhood manually below.');
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setError('Location request timed out. Please retry or enter your Indian city manually below.');
        } else {
          setError('Your current location is unavailable. Enter your Indian city or neighbourhood manually below.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualQuery.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 2) {
      setError('Enter at least 2 characters for an Indian city, locality, or landmark.');
      return;
    }
    setSearchingLocation(true);
    setError(null);
    try {
      const results = await tripService.searchLocations(cleaned);
      setSearchResults(results);
      if (results.length === 0) {
        setError('No matching Indian location found. Try adding the city or state name.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Location search failed.');
    } finally {
      setSearchingLocation(false);
    }
  };

  const handleSelectOrigin = (item: LocationSearchItem) => {
    setNearbyPlaces([]);
    setSelectedPlaceId(null);
    const hasDistinctState = item.state && item.state.trim().toLowerCase() !== item.name.trim().toLowerCase();
    setOrigin({
      lat: item.latitude,
      lon: item.longitude,
      label: hasDistinctState ? `${item.name}, ${item.state}` : item.name,
    });
    setSearchResults([]);
    setManualQuery(item.name);
  };

  const markers: MapMarkerPoint[] = useMemo(() => {
    return nearbyPlaces.map((p, idx) => ({
      id: p.external_id,
      label: p.name,
      sublabel: `${p.category} · ${p.distance_km} km away · ${p.address}`,
      latitude: p.latitude,
      longitude: p.longitude,
      orderNumber: idx + 1,
    }));
  }, [nearbyPlaces]);

  const mapCenter = useMemo<[number, number]>(
    () => (origin ? [origin.lat, origin.lon] : [20.5937, 78.9629]),
    [origin]
  );

  const originMapPoint = useMemo(
    () =>
      origin
        ? {
            latitude: origin.lat,
            longitude: origin.lon,
            label: origin.label,
            radiusKm,
          }
        : null,
    [origin, radiusKm]
  );

  const selectedTrip = useMemo(
    () => trips.find((t) => t.id === Number(selectedTripId)) || null,
    [trips, selectedTripId]
  );

  const selectedTripPlaceNames = useMemo(
    () => new Set((selectedTrip?.places || []).map((p) => p.name.trim().toLowerCase())),
    [selectedTrip]
  );

  const handleAddToTrip = async (place: NearbyPlaceItem) => {
    setMessage(null);
    setError(null);
    if (!selectedTripId) {
      setError('Create or select a trip first to add nearby places.');
      return;
    }
    setAddingPlaceId(place.external_id);
    try {
      const added = await tripService.addPlace(Number(selectedTripId), {
        name: place.name,
        category: toTripPlaceCategory(place.category),
        neighborhood: place.address,
        source: 'nearby',
        latitude: place.latitude,
        longitude: place.longitude,
        notes: `${place.distance_km} km from ${origin?.label || 'origin'} (${place.provider})`,
      });
      setTrips((prev) =>
        prev.map((t) => (t.id === Number(selectedTripId) ? { ...t, places: [...t.places, added] } : t))
      );
      setMessage(`Added "${place.name}" (${place.distance_km} km away) to your selected trip.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add place.');
    } finally {
      setAddingPlaceId(null);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppNavbar />

      <main className="container" style={{ flex: 1, paddingTop: '2.25rem', paddingBottom: '4rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <span className="eyebrow">Accurate Geolocation & Distance Sorting</span>
            <h1 className="h-1" style={{ margin: '0.25rem 0 0.25rem' }}>Nearby Places</h1>
            <p className="text-muted" style={{ margin: 0 }}>
              Find genuinely nearby landmarks, restaurants, museums, and parks sorted by real Haversine distance.
            </p>
          </div>

          <div className="field-group" style={{ minWidth: '250px' }}>
            <label className="field-label" htmlFor="target-trip">Add places to trip</label>
            <select
              id="target-trip"
              className="select"
              value={selectedTripId}
              onChange={(e) => setSelectedTripId(e.target.value ? Number(e.target.value) : '')}
            >
              {trips.length === 0 ? (
                <option value="">No trips yet</option>
              ) : (
                trips.map((t) => (
                  <option key={t.id} value={t.id}>{t.title} ({t.destination})</option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Location Permission & Manual Entry Card */}
        <div className="card" style={{ padding: '1.25rem', marginBottom: '1.5rem', display: 'grid', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ maxWidth: '640px' }}>
              <div style={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Navigation size={16} style={{ color: 'var(--color-accent)' }} />
                <span>
                  {origin
                    ? `Searching around: ${origin.label} (${origin.lat}, ${origin.lon})`
                    : 'Share your current location or enter an Indian city/locality'}
                </span>
              </div>
              <p className="text-muted" style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem' }}>
                Location permission is used solely to calculate real distances to nearby places around you.
                {permissionState === 'denied' && ' Permission denied — use manual search on the right.'}
              </p>
            </div>

            <button type="button" className="btn btn-primary btn-sm" onClick={handleRequestLocation}>
              <LocateFixed size={15} /> Use my current location
            </button>
          </div>

          <form onSubmit={handleManualSearch} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 260px' }}>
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
                type="text"
                className="input"
                placeholder="Or enter a location manually (e.g. Indiranagar Bengaluru, Fort Kochi, Hawa Mahal Jaipur)"
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                style={{ paddingLeft: '2.25rem' }}
              />
            </div>
            <button type="submit" className="btn btn-secondary btn-sm" disabled={searchingLocation}>
              {searchingLocation ? 'Searching...' : 'Find location'}
            </button>
          </form>

          {searchResults.length > 0 && (
            <div style={{ display: 'grid', gap: '0.375rem' }}>
              {searchResults.map((res) => (
                <button
                  key={`${res.name}-${res.latitude}-${res.longitude}`}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ justifyContent: 'flex-start', textAlign: 'left', border: '1px solid var(--color-border)' }}
                  onClick={() => handleSelectOrigin(res)}
                >
                  <MapPin size={14} style={{ color: 'var(--color-accent)', flexShrink: 0 }} />
                  <span style={{ fontWeight: 500 }}>{res.name}</span>
                  <span className="text-muted" style={{ fontSize: '0.75rem' }}>{res.display_name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {message && (
          <div style={{ marginBottom: '1rem' }}>
            <StatusBanner variant="success">{message}</StatusBanner>
          </div>
        )}
        {error && (
          <div style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{ flex: 1 }}>
              <StatusBanner variant="error">{error}</StatusBanner>
            </div>
            {origin && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void loadNearbyForCoords(origin.lat, origin.lon, radiusKm, category)}
              >
                <RefreshCw size={14} /> Retry
              </button>
            )}
          </div>
        )}

        {/* Radius & Category Controls */}
        <div className="card" style={{ padding: '1rem', marginBottom: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {NEARBY_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`btn btn-sm ${category === c ? 'btn-primary' : 'btn-secondary'}`}
              >
                {c}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <span className="text-muted" style={{ fontSize: '0.8125rem' }}>Radius:</span>
            {[2, 5, 10, 15].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRadiusKm(r)}
                className={`btn btn-sm ${radiusKm === r ? 'btn-primary' : 'btn-secondary'}`}
              >
                {r} km
              </button>
            ))}
          </div>
        </div>

        <div className="planner-split">
          <div style={{ display: 'grid', gap: '0.875rem' }}>
            {!origin ? (
              <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
                <LocateFixed size={26} style={{ color: 'var(--color-accent)', margin: '0 auto 0.6rem' }} />
                <h2 className="h-3" style={{ margin: '0 0 0.4rem' }}>Select a starting location</h2>
                <p className="text-muted" style={{ margin: 0 }}>
                  Click <strong>Use my current location</strong> or search an Indian neighbourhood above to
                  discover genuinely nearby places sorted by distance.
                </p>
              </div>
            ) : loadingNearby ? (
              <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
                <p className="text-muted" style={{ margin: 0 }}>
                  Searching within {radiusKm} km of {origin.label}...
                </p>
              </div>
            ) : nearbyPlaces.length === 0 ? (
              <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
                <h2 className="h-3" style={{ margin: '0 0 0.4rem' }}>No places found within {radiusKm} km</h2>
                <p className="text-muted" style={{ margin: 0 }}>
                  Try increasing the search radius or switching the category filter to All.
                </p>
              </div>
            ) : (
              <>
                <div className="text-muted" style={{ fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Showing {nearbyPlaces.length} places sorted closest first ({providerLabel})</span>
                  {!googleConfigured && (
                    <span className="text-mono">Google Places API key unset · Using {providerLabel || 'OpenStreetMap'}</span>
                  )}
                </div>
                {nearbyPlaces.map((p, idx) => {
                  const isSelected = selectedPlaceId === p.external_id;
                  const isAdding = addingPlaceId === p.external_id;
                  const isAdded = selectedTripPlaceNames.has(p.name.trim().toLowerCase());
                  return (
                  <div
                    key={p.external_id}
                    className="card"
                    onClick={() => setSelectedPlaceId(p.external_id)}
                    style={{
                      padding: '1.125rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '1rem',
                      alignItems: 'center',
                      cursor: 'pointer',
                      borderColor: isSelected ? 'var(--color-accent)' : undefined,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
                        <span className="text-mono" style={{ color: 'var(--color-accent)', fontSize: '0.78rem' }}>
                          #{idx + 1}
                        </span>
                        <span style={{ fontWeight: 500 }}>{p.name}</span>
                        <span className="badge badge-accent">{p.category}</span>
                        <span className="badge text-mono">{p.distance_km} km</span>
                      </div>
                      <div className="text-muted" style={{ fontSize: '0.8125rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <MapPin size={13} /> {p.address}
                      </div>
                      {(p.opening_hours || p.phone) && (
                        <div className="text-muted" style={{ fontSize: '0.75rem', marginTop: '0.2rem' }}>
                          {p.opening_hours ? `Hours: ${p.opening_hours}` : ''}
                          {p.opening_hours && p.phone ? ' · ' : ''}
                          {p.phone ? `Tel: ${p.phone}` : ''}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
                      <a
                        href={p.google_maps_url || buildGoogleMapsPlaceUrl({ latitude: p.latitude, longitude: p.longitude, label: p.name })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-sm"
                        onClick={(e) => e.stopPropagation()}
                        title="Open in Google Maps"
                      >
                        <ExternalLink size={14} /> Maps
                      </a>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={isAdding || isAdded}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleAddToTrip(p);
                        }}
                      >
                        <Plus size={15} /> {isAdded ? 'Added' : isAdding ? 'Adding...' : 'Add'}
                      </button>
                    </div>
                  </div>
                  );
                })}
              </>
            )}
          </div>

          <div className="card" style={{ padding: '0.875rem', position: 'sticky', top: '80px' }}>
            <LeafletMap
              center={mapCenter}
              zoom={origin ? 13 : 5}
              markers={markers}
              originPoint={originMapPoint}
              selectedMarkerId={selectedPlaceId}
              onSelectMarker={(id) => setSelectedPlaceId(String(id))}
              height="560px"
            />
          </div>
        </div>
      </main>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Calendar, Edit3, ExternalLink, Fuel, MapPin, Navigation, Route, Search, Trash2 } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { LeafletMap, MapMarkerPoint } from '@/components/maps/LeafletMap';
import { Modal } from '@/components/modals/Modal';
import { StatusBanner } from '@/components/common/StatusBanner';
import { tripService } from '@/services/tripService';
import { LocationSearchItem, NearbyPlaceItem, RouteResponse, Trip } from '@/types';
import { formatIndianDate, formatInr } from '@/utils/format';
import { buildGoogleMapsDirectionsUrl, buildGoogleMapsPlaceUrl } from '@/utils/googleMaps';

const DEFAULT_INDIA_CENTER: [number, number] = [20.5937, 78.9629];
const SERVICE_CATEGORIES = ['Fuel', 'Hotel', 'Restaurant', 'Hospital', 'Pharmacy', 'ATM', 'Parking', 'Landmark', 'All'] as const;

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

export const TripDetails: React.FC = () => {
  const { tripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Duration & travellers
  const [editDays, setEditDays] = useState<number>(3);
  const [editTravellers, setEditTravellers] = useState<number>(2);
  const [updatingTrip, setUpdatingTrip] = useState(false);
  const [updateNotice, setUpdateNotice] = useState<string | null>(null);

  // Starting point, destination, route & fuel calculator
  const [originInput, setOriginInput] = useState('');
  const [originCoords, setOriginCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [originSuggestions, setOriginSuggestions] = useState<LocationSearchItem[]>([]);
  const [destInput, setDestInput] = useState('');
  const [destCoords, setDestCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [destSuggestions, setDestSuggestions] = useState<LocationSearchItem[]>([]);
  const [travelMode, setTravelMode] = useState<'car' | 'bike' | 'bus' | 'public_transport' | 'metro' | 'driving' | 'walking' | 'cycling'>('car');
  const [mileageKmpl, setMileageKmpl] = useState<string>('15');
  const [fuelPriceInr, setFuelPriceInr] = useState<string>('102');
  const [routeInfo, setRouteInfo] = useState<RouteResponse | null>(null);
  const [calculatingRoute, setCalculatingRoute] = useState(false);
  const [savingRoute, setSavingRoute] = useState(false);

  // Essential services near destination / along route
  const [serviceScope, setServiceScope] = useState<'destination' | 'route'>('destination');
  const [serviceCategory, setServiceCategory] = useState<string>('Fuel');
  const [serviceRadius, setServiceRadius] = useState<number>(5);
  const [services, setServices] = useState<NearbyPlaceItem[]>([]);
  const [servicesProvider, setServicesProvider] = useState<string>('');
  const [loadingServices, setLoadingServices] = useState(false);
  const [servicesError, setServicesError] = useState<string | null>(null);

  useEffect(() => {
    if (!tripId) return;
    tripService
      .getTrip(Number(tripId))
      .then((data) => {
        setTrip(data);
        setEditDays(data.days);
        setEditTravellers(data.travellers_count || 2);
        setOriginInput(data.origin_city || '');
        if (data.origin_latitude != null && data.origin_longitude != null) {
          setOriginCoords({ lat: data.origin_latitude, lon: data.origin_longitude });
        }
        setDestInput(data.destination || '');
        if (data.destination_latitude != null && data.destination_longitude != null) {
          setDestCoords({ lat: data.destination_latitude, lon: data.destination_longitude });
        }
        if (data.travel_mode) {
          setTravelMode(data.travel_mode === 'driving' ? 'car' : data.travel_mode);
        }
        if (data.vehicle_mileage_kmpl) {
          setMileageKmpl(String(data.vehicle_mileage_kmpl));
        } else if (data.travel_mode === 'bike') {
          setMileageKmpl('45');
        }
        if (data.fuel_price_inr) setFuelPriceInr(String(data.fuel_price_inr));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load trip details.'))
      .finally(() => setLoading(false));
  }, [tripId]);

  const parsedWarnings: string[] = useMemo(() => {
    if (!trip?.scheduling_warnings) return [];
    try {
      const parsed = JSON.parse(trip.scheduling_warnings);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [trip]);

  const routingMode: 'driving' | 'walking' | 'cycling' =
    travelMode === 'walking' ? 'walking' : travelMode === 'cycling' ? 'cycling' : 'driving';

  const firstPlaceWithCoords = trip?.places.find((p) => p.latitude != null && p.longitude != null);
  const serviceDestLat = destCoords?.lat ?? firstPlaceWithCoords?.latitude ?? null;
  const serviceDestLon = destCoords?.lon ?? firstPlaceWithCoords?.longitude ?? null;

  // Calculate real road route whenever origin & destination coordinates + mode are available
  useEffect(() => {
    if (!originCoords || !destCoords) {
      setRouteInfo(null);
      return;
    }
    let cancelled = false;
    setCalculatingRoute(true);
    tripService
      .calculateRoute(
        [
          { latitude: originCoords.lat, longitude: originCoords.lon, name: originInput || 'Start' },
          { latitude: destCoords.lat, longitude: destCoords.lon, name: destInput || 'Destination' },
        ],
        routingMode
      )
      .then((res) => {
        if (!cancelled) setRouteInfo(res);
      })
      .catch(() => {
        if (!cancelled) setRouteInfo(null);
      })
      .finally(() => {
        if (!cancelled) setCalculatingRoute(false);
      });
    return () => {
      cancelled = true;
    };
  }, [originCoords, destCoords, routingMode, originInput, destInput]);

  // Fetch nearby essential services (near destination or along route)
  useEffect(() => {
    if (serviceDestLat == null || serviceDestLon == null) return;
    let cancelled = false;
    setLoadingServices(true);
    setServicesError(null);

    const req =
      serviceScope === 'route' && originCoords && destCoords
        ? tripService.findRouteServices(
            [
              { latitude: originCoords.lat, longitude: originCoords.lon },
              { latitude: destCoords.lat, longitude: destCoords.lon },
            ],
            serviceRadius,
            serviceCategory
          )
        : tripService.findNearbyPlaces(serviceDestLat, serviceDestLon, serviceRadius, serviceCategory);

    req
      .then((res) => {
        if (!cancelled) {
          setServices(res.places);
          setServicesProvider(res.provider);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setServices([]);
          setServicesError(err instanceof Error ? err.message : 'Unable to fetch nearby services.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingServices(false);
      });

    return () => {
      cancelled = true;
    };
  }, [serviceDestLat, serviceDestLon, originCoords, destCoords, serviceScope, serviceCategory, serviceRadius]);

  const fuelMetrics = useMemo(() => {
    const dist = routeInfo?.total_distance_km || 0;
    const mileage = Number(mileageKmpl);
    const price = Number(fuelPriceInr);
    const usesFuel = travelMode === 'driving' || travelMode === 'car' || travelMode === 'bike';
    if (!usesFuel || dist <= 0 || !Number.isFinite(mileage) || mileage <= 0 || !Number.isFinite(price) || price <= 0) {
      return null;
    }
    const fuelLitres = dist / mileage;
    const fuelCostInr = Math.round(fuelLitres * price);
    return {
      fuelLitres: Number(fuelLitres.toFixed(2)),
      fuelCostInr,
    };
  }, [routeInfo, mileageKmpl, fuelPriceInr, travelMode]);

  const handleSearchOrigin = async () => {
    if (originInput.trim().length < 2) return;
    try {
      const res = await tripService.searchLocations(originInput.trim());
      setOriginSuggestions(res);
    } catch {
      setOriginSuggestions([]);
    }
  };

  const handleSearchDest = async () => {
    if (destInput.trim().length < 2) return;
    try {
      const res = await tripService.searchLocations(destInput.trim());
      setDestSuggestions(res);
    } catch {
      setDestSuggestions([]);
    }
  };

  const handleSaveRouteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trip) return;
    setSavingRoute(true);
    setError(null);
    setUpdateNotice(null);
    try {
      const cleanedOrigin = originInput.trim();
      const updated = await tripService.updateTrip(trip.id, {
        origin_city: cleanedOrigin || null,
        origin_latitude: cleanedOrigin ? originCoords?.lat : null,
        origin_longitude: cleanedOrigin ? originCoords?.lon : null,
        destination: destInput.trim() || trip.destination,
        destination_latitude: destCoords?.lat,
        destination_longitude: destCoords?.lon,
        travel_mode: travelMode,
        route_distance_km: cleanedOrigin ? routeInfo?.total_distance_km : null,
        vehicle_mileage_kmpl: Number(mileageKmpl) > 0 ? Number(mileageKmpl) : undefined,
        fuel_price_inr: Number(fuelPriceInr) > 0 ? Number(fuelPriceInr) : undefined,
      });
      setTrip(updated);
      if (updated.origin_latitude != null && updated.origin_longitude != null) {
        setOriginCoords({ lat: updated.origin_latitude, lon: updated.origin_longitude });
      } else {
        setOriginCoords(null);
      }
      if (updated.destination_latitude != null && updated.destination_longitude != null) {
        setDestCoords({ lat: updated.destination_latitude, lon: updated.destination_longitude });
      }
      setUpdateNotice('Starting point, destination, route mode, and fuel settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save route settings.');
    } finally {
      setSavingRoute(false);
    }
  };

  const handleUpdateDurationOrTravellers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trip) return;
    setUpdatingTrip(true);
    setError(null);
    setUpdateNotice(null);
    try {
      const updated = await tripService.updateTrip(trip.id, {
        days: editDays,
        travellers_count: editTravellers,
      });
      setTrip(updated);
      setEditDays(updated.days);
      setEditTravellers(updated.travellers_count || 2);
      setUpdateNotice(
        updated.days !== trip.days
          ? `Trip updated to ${updated.days} days and all places were reorganised.`
          : 'Trip travellers & pricing updated.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update trip.');
    } finally {
      setUpdatingTrip(false);
    }
  };

  const markers: MapMarkerPoint[] = useMemo(() => {
    const pts: MapMarkerPoint[] = [];
    if (originCoords) {
      pts.push({
        id: 'route-origin',
        label: `Start: ${originInput || 'Origin'}`,
        sublabel: 'Starting point',
        latitude: originCoords.lat,
        longitude: originCoords.lon,
        orderNumber: 'S',
        color: '#1C1C1E',
      });
    }
    if (destCoords) {
      pts.push({
        id: 'route-dest',
        label: `Destination: ${destInput || trip?.destination || 'Destination'}`,
        sublabel: 'Trip destination',
        latitude: destCoords.lat,
        longitude: destCoords.lon,
        color: '#A4483A',
      });
    }
    const items = trip?.itinerary_items.length ? trip.itinerary_items : trip?.places || [];
    items
      .filter((item) => item.latitude != null && item.longitude != null)
      .forEach((item, idx) => {
        pts.push({
          id: item.id,
          label: 'title' in item ? item.title : item.name,
          sublabel: item.category,
          latitude: item.latitude!,
          longitude: item.longitude!,
          orderNumber: idx + 1,
          dayNumber: 'day_number' in item ? item.day_number : 1,
        });
      });
    return pts;
  }, [trip, originCoords, destCoords, originInput, destInput]);

  const googleRouteUrl = useMemo(() => {
    if (!destCoords) return null;
    return buildGoogleMapsDirectionsUrl(
      originCoords ? { latitude: originCoords.lat, longitude: originCoords.lon, label: originInput } : { label: originInput },
      { latitude: destCoords.lat, longitude: destCoords.lon, label: destInput },
      [],
      routingMode
    );
  }, [originCoords, destCoords, originInput, destInput, routingMode]);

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
        ) : error && !trip ? (
          <StatusBanner variant="error">{error}</StatusBanner>
        ) : !trip ? (
          <StatusBanner variant="error">Trip not found.</StatusBanner>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
              <div>
                <span className="eyebrow">Trip Overview</span>
                <h1 className="h-1" style={{ margin: '0.25rem 0 0.5rem' }}>{trip.title}</h1>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <MapPin size={15} /> {trip.origin_city ? `${trip.origin_city} → ` : ''}{trip.destination}{trip.destination_state ? `, ${trip.destination_state}` : ''}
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

            {error && (
              <div style={{ marginBottom: '1rem' }}>
                <StatusBanner variant="error">{error}</StatusBanner>
              </div>
            )}
            {updateNotice && (
              <div style={{ marginBottom: '1rem' }}>
                <StatusBanner variant="success">{updateNotice}</StatusBanner>
              </div>
            )}
            {parsedWarnings.length > 0 && (
              <div style={{ marginBottom: '1rem' }}>
                <StatusBanner variant="warning">{parsedWarnings.join(' ')}</StatusBanner>
              </div>
            )}

            <div className="planner-split">
              <div style={{ display: 'grid', gap: '1.25rem' }}>
                {/* Route, Road Distance & Fuel Cost Calculator */}
                <section className="card" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    <h2 className="h-3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Navigation size={16} style={{ color: 'var(--color-accent)' }} /> Route, Distance &amp; Fuel Estimate
                    </h2>
                    {googleRouteUrl && (
                      <a href={googleRouteUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                        <ExternalLink size={14} /> Open Route in Google Maps
                      </a>
                    )}
                  </div>

                  <form onSubmit={handleSaveRouteSettings} style={{ display: 'grid', gap: '0.75rem' }}>
                    <div className="grid-2">
                      <div className="field-group">
                        <label className="field-label" htmlFor="route-origin">Starting Point</label>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <input
                            id="route-origin"
                            className="input"
                            placeholder="e.g. Bengaluru, Karnataka"
                            value={originInput}
                            onChange={(e) => {
                              setOriginInput(e.target.value);
                              setOriginCoords(null);
                            }}
                          />
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleSearchOrigin()}>
                            <Search size={14} />
                          </button>
                        </div>
                        {originSuggestions.length > 0 && (
                          <div style={{ display: 'grid', gap: '0.25rem', marginTop: '0.25rem' }}>
                            {originSuggestions.slice(0, 3).map((s) => (
                              <button
                                key={`${s.name}-${s.latitude}`}
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ justifyContent: 'flex-start', textAlign: 'left', border: '1px solid var(--color-border)' }}
                                onClick={() => {
                                  setOriginInput(s.state && s.state.toLowerCase() !== s.name.toLowerCase() ? `${s.name}, ${s.state}` : s.name);
                                  setOriginCoords({ lat: s.latitude, lon: s.longitude });
                                  setOriginSuggestions([]);
                                }}
                              >
                                {s.name}{s.state ? `, ${s.state}` : ''}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="field-group">
                        <label className="field-label" htmlFor="route-dest">Destination</label>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <input
                            id="route-dest"
                            className="input"
                            placeholder="e.g. Manali, Himachal Pradesh"
                            value={destInput}
                            onChange={(e) => {
                              setDestInput(e.target.value);
                              setDestCoords(null);
                            }}
                          />
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleSearchDest()}>
                            <Search size={14} />
                          </button>
                        </div>
                        {destSuggestions.length > 0 && (
                          <div style={{ display: 'grid', gap: '0.25rem', marginTop: '0.25rem' }}>
                            {destSuggestions.slice(0, 3).map((s) => (
                              <button
                                key={`${s.name}-${s.latitude}`}
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ justifyContent: 'flex-start', textAlign: 'left', border: '1px solid var(--color-border)' }}
                                onClick={() => {
                                  setDestInput(s.name);
                                  setDestCoords({ lat: s.latitude, lon: s.longitude });
                                  setDestSuggestions([]);
                                }}
                              >
                                {s.name}{s.state ? `, ${s.state}` : ''}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
                      <div className="field-group">
                        <label className="field-label" htmlFor="travel-mode">Travel Mode</label>
                        <select
                          id="travel-mode"
                          className="select"
                          value={travelMode}
                          onChange={(e) => {
                            const nextMode = e.target.value as typeof travelMode;
                            setTravelMode(nextMode);
                            if (nextMode === 'bike' && mileageKmpl === '15') setMileageKmpl('45');
                            if ((nextMode === 'car' || nextMode === 'driving') && mileageKmpl === '45') setMileageKmpl('15');
                          }}
                        >
                          <option value="car">Car / Cab (Driving)</option>
                          <option value="bike">Bike / Motorcycle</option>
                          <option value="bus">Bus (Road)</option>
                          <option value="public_transport">Public Transport</option>
                          <option value="cycling">Cycling</option>
                          <option value="walking">Walking</option>
                        </select>
                      </div>
                      <div className="field-group">
                        <label className="field-label" htmlFor="vehicle-mileage">Mileage (km/L)</label>
                        <input
                          id="vehicle-mileage"
                          type="number"
                          min={1}
                          step="0.5"
                          className="input text-mono"
                          value={mileageKmpl}
                          onChange={(e) => setMileageKmpl(e.target.value)}
                        />
                      </div>
                      <div className="field-group">
                        <label className="field-label" htmlFor="fuel-price">Fuel Price (₹/L)</label>
                        <input
                          id="fuel-price"
                          type="number"
                          min={1}
                          step="0.5"
                          className="input text-mono"
                          value={fuelPriceInr}
                          onChange={(e) => setFuelPriceInr(e.target.value)}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="submit" className="btn btn-primary btn-sm" disabled={savingRoute}>
                        {savingRoute ? 'Saving...' : 'Save Route & Recalculate'}
                      </button>
                    </div>
                  </form>

                  {calculatingRoute ? (
                    <p className="text-muted" style={{ margin: '0.75rem 0 0', fontSize: '0.85rem' }}>
                      Calculating actual road distance and travel duration...
                    </p>
                  ) : routeInfo && routeInfo.total_distance_km > 0 ? (
                    <div style={{ marginTop: '0.875rem', padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--color-bg)', display: 'grid', gap: '0.35rem', fontSize: '0.85rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Road Distance ({routeInfo.provider})</span>
                        <span className="text-mono" style={{ fontWeight: 600 }}>{routeInfo.total_distance_km} km</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Straight-Line Distance (Haversine)</span>
                        <span className="text-mono">{routeInfo.straight_line_km ?? '—'} km</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Estimated Travel Duration ({routeInfo.travel_mode || travelMode})</span>
                        <span className="text-mono" style={{ fontWeight: 600 }}>{formatDuration(routeInfo.total_duration_minutes)}</span>
                      </div>
                      {fuelMetrics && (
                        <>
                          <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '0.35rem', marginTop: '0.2rem', display: 'flex', justifyContent: 'space-between' }}>
                            <span>Estimated Fuel Required ({mileageKmpl} km/L)</span>
                            <span className="text-mono">{fuelMetrics.fuelLitres} L</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                            <span>Estimated Fuel Expense (₹{fuelPriceInr}/L)</span>
                            <span className="text-mono">{formatInr(fuelMetrics.fuelCostInr)}</span>
                          </div>
                          <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                            Fuel estimate is based on road distance; highway tolls and parking are not included (live toll data unavailable).
                          </span>
                        </>
                      )}
                    </div>
                  ) : (
                    <p className="text-muted" style={{ margin: '0.75rem 0 0', fontSize: '0.8125rem' }}>
                      Enter a Starting Point (e.g. Bengaluru) and click Save Route &amp; Recalculate to compute road distance, travel time, and fuel cost.
                    </p>
                  )}
                </section>

                {/* Duration, Travellers & Dynamic Estimate */}
                <section className="card" style={{ padding: '1.25rem' }}>
                  <h2 className="h-3" style={{ margin: '0 0 0.75rem' }}>Duration, Travellers &amp; Dynamic Estimate</h2>
                  <form onSubmit={handleUpdateDurationOrTravellers} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end', marginBottom: '1rem' }}>
                    <div className="field-group" style={{ minWidth: '110px' }}>
                      <label className="field-label" htmlFor="edit-days">Days (1–21)</label>
                      <input
                        id="edit-days"
                        type="number"
                        min={1}
                        max={21}
                        className="input"
                        value={editDays}
                        onChange={(e) => setEditDays(Math.max(1, Math.min(21, Number(e.target.value) || 1)))}
                      />
                    </div>
                    <div className="field-group" style={{ minWidth: '110px' }}>
                      <label className="field-label" htmlFor="edit-travellers">Travellers</label>
                      <input
                        id="edit-travellers"
                        type="number"
                        min={1}
                        max={20}
                        className="input"
                        value={editTravellers}
                        onChange={(e) => setEditTravellers(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                      />
                    </div>
                    <button type="submit" className="btn btn-secondary btn-sm" disabled={updatingTrip}>
                      {updatingTrip ? 'Updating...' : 'Apply & Recalculate'}
                    </button>
                  </form>

                  {trip.pricing_breakdown && (
                    <div style={{ display: 'grid', gap: '0.4rem', fontSize: '0.85rem', padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--color-bg)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Stay ({Math.max(0, trip.pricing_breakdown.days - 1)} nights)</span>
                        <span className="text-mono">{formatInr(trip.pricing_breakdown.stay_inr)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Food &amp; Dining ({trip.pricing_breakdown.travellers_count} travellers)</span>
                        <span className="text-mono">{formatInr(trip.pricing_breakdown.food_inr)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Local Transport (route-based)</span>
                        <span className="text-mono">{formatInr(trip.pricing_breakdown.local_transport_inr)}</span>
                      </div>
                      {trip.pricing_breakdown.intercity_travel_inr > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Intercity Travel Estimate</span>
                          <span className="text-mono">{formatInr(trip.pricing_breakdown.intercity_travel_inr)}</span>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Attraction Entry Fees (est.)</span>
                        <span className="text-mono">{formatInr(trip.pricing_breakdown.entry_fees_inr)}</span>
                      </div>
                      <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '0.4rem', marginTop: '0.2rem', display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                        <span>Total Estimated ({formatInr(trip.pricing_breakdown.per_person_inr)} / person)</span>
                        <span className="text-mono">{formatInr(trip.pricing_breakdown.total_estimated_inr)}</span>
                      </div>
                      <p className="text-muted" style={{ margin: '0.25rem 0 0', fontSize: '0.75rem' }}>
                        {trip.pricing_breakdown.fee_basis}
                      </p>
                    </div>
                  )}
                </section>

                {/* Nearby Essential Services (Near Destination or Along Route) */}
                <section className="card" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    <h2 className="h-3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Fuel size={16} style={{ color: 'var(--color-accent)' }} /> Essential Services
                    </h2>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${serviceScope === 'destination' ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setServiceScope('destination')}
                      >
                        Near Destination
                      </button>
                      {originCoords && destCoords && (
                        <button
                          type="button"
                          className={`btn btn-sm ${serviceScope === 'route' ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => setServiceScope('route')}
                        >
                          Along Route
                        </button>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.75rem' }}>
                    {SERVICE_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={`btn btn-sm ${serviceCategory === cat ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setServiceCategory(cat)}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <span className="text-muted" style={{ fontSize: '0.78rem' }}>Radius:</span>
                    {[2, 5, 10, 15].map((r) => (
                      <button
                        key={r}
                        type="button"
                        className={`btn btn-sm ${serviceRadius === r ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setServiceRadius(r)}
                      >
                        {r} km
                      </button>
                    ))}
                  </div>

                  {loadingServices ? (
                    <p className="text-muted" style={{ margin: 0, fontSize: '0.85rem' }}>Searching real nearby services...</p>
                  ) : servicesError ? (
                    <StatusBanner variant="error">{servicesError}</StatusBanner>
                  ) : services.length === 0 ? (
                    <p className="text-muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                      No {serviceCategory} services found within {serviceRadius} km. Try increasing the radius.
                    </p>
                  ) : (
                    <div style={{ display: 'grid', gap: '0.5rem' }}>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                        {services.length} results via {servicesProvider}
                      </div>
                      {services.slice(0, 8).map((s) => (
                        <div
                          key={s.external_id}
                          style={{
                            padding: '0.65rem 0.75rem',
                            borderRadius: 'var(--radius-sm)',
                            backgroundColor: 'var(--color-bg)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '0.75rem',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 500, fontSize: '0.85rem', display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                              <span>{s.name}</span>
                              <span className="badge text-mono">{s.distance_km} km</span>
                              {s.rating != null && <span className="badge">★ {s.rating}</span>}
                            </div>
                            <div className="text-muted" style={{ fontSize: '0.75rem' }}>{s.address}</div>
                            {(s.opening_hours || s.phone) && (
                              <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                                {s.opening_hours ? `Hours: ${s.opening_hours}` : ''}
                                {s.opening_hours && s.phone ? ' · ' : ''}
                                {s.phone ? `Tel: ${s.phone}` : ''}
                              </div>
                            )}
                          </div>
                          <a
                            href={s.google_maps_url || buildGoogleMapsPlaceUrl({ latitude: s.latitude, longitude: s.longitude, label: s.name })}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                            style={{ flexShrink: 0 }}
                          >
                            <ExternalLink size={13} /> Maps
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="card" style={{ padding: '1.25rem' }}>
                  <h2 className="h-3" style={{ margin: '0 0 0.75rem' }}>Confirmed Places ({trip.places.length})</h2>
                  {trip.places.length === 0 ? (
                    <p className="text-muted" style={{ margin: 0 }}>No places added yet.</p>
                  ) : (
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
                      {trip.places.map((p) => (
                        <li key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.75rem', backgroundColor: 'var(--color-bg)', borderRadius: 'var(--radius-sm)' }}>
                          <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>{p.name}</span>
                          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <span className="badge">{p.category}</span>
                            {p.latitude != null && p.longitude != null && (
                              <a
                                href={buildGoogleMapsPlaceUrl({ latitude: p.latitude, longitude: p.longitude, label: p.name })}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-ghost btn-sm"
                                title="Open in Google Maps"
                              >
                                <ExternalLink size={13} />
                              </a>
                            )}
                          </div>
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

              <div className="card" style={{ padding: '0.75rem', position: 'sticky', top: '80px', alignSelf: 'start' }}>
                <LeafletMap
                  center={DEFAULT_INDIA_CENTER}
                  zoom={5}
                  markers={markers}
                  routeGeometry={routeInfo?.geometry || []}
                  drawRoutesByDay={!routeInfo?.geometry?.length && trip.itinerary_items.length > 0}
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

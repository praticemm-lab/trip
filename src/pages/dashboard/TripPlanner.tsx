import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapPin, Plus, Route, ScanText, Trash2, Upload, Check, CheckCircle2 } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { LeafletMap, MapMarkerPoint } from '@/components/maps/LeafletMap';
import { Modal } from '@/components/modals/Modal';
import { StatusBanner } from '@/components/common/StatusBanner';
import { tripService } from '@/services/tripService';
import { OcrExtractedCandidate, PlaceCategory, Trip } from '@/types';

const FILTER_CATEGORIES: Array<'All' | PlaceCategory> = ['All', 'Landmark', 'Food', 'Museum', 'Nature', 'Market'];
const DEFAULT_INDIA_CENTER: [number, number] = [20.5937, 78.9629];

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
  const [selectedPlaceId, setSelectedPlaceId] = useState<number | null>(null);

  // OCR Modal state (strictly separated from map layout)
  const [ocrOpen, setOcrOpen] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrPreviewUrl, setOcrPreviewUrl] = useState<string | null>(null);
  const [ocrEngine, setOcrEngine] = useState('');
  const [ocrCandidates, setOcrCandidates] = useState<OcrExtractedCandidate[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());

  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!tripId) return;
    setLoading(true);
    tripService
      .getTrip(Number(tripId))
      .then((data) => {
        setTrip(data);
        if (data.places.length > 0) setSelectedPlaceId(data.places[0].id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load trip.'))
      .finally(() => setLoading(false));
  }, [tripId]);

  useEffect(() => {
    return () => {
      if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl);
    };
  }, [ocrPreviewUrl]);

  const filteredPlaces = useMemo(() => {
    if (!trip) return [];
    if (activeCategory === 'All') return trip.places;
    return trip.places.filter((p) => p.category === activeCategory);
  }, [trip, activeCategory]);

  const mapMarkers: MapMarkerPoint[] = useMemo(() => {
    return filteredPlaces
      .filter((p) => p.latitude != null && p.longitude != null)
      .map((p, idx) => ({
        id: p.id,
        label: p.name,
        sublabel: `${p.category} · ${p.neighborhood || trip?.destination || ''}`,
        latitude: p.latitude!,
        longitude: p.longitude!,
        orderNumber: idx + 1,
      }));
  }, [filteredPlaces, trip?.destination]);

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
      setSelectedPlaceId(added.id);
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

  const handleOcrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !trip) return;
    setOcrError(null);

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setOcrError('Unsupported file format. Please upload a PNG, JPG, or WEBP image.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setOcrError('File size exceeds 8 MB. Please choose a smaller screenshot.');
      return;
    }

    if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl);
    setOcrPreviewUrl(URL.createObjectURL(file));
    setOcrLoading(true);
    setOcrCandidates([]);

    try {
      const res = await tripService.extractPlacesFromScreenshot(trip.id, file);
      setOcrEngine(res.engine);
      setOcrCandidates(res.candidates);
      setSelectedIndices(new Set(res.candidates.map((_, idx) => idx)));
      if (res.candidates.length === 0) {
        setOcrError(
          'No readable place names were detected in this image. Try a clearer screenshot with visible text, or add places manually.'
        );
      }
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'OCR extraction failed.');
    } finally {
      setOcrLoading(false);
      e.target.value = '';
    }
  };

  const toggleCandidate = (idx: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const updateCandidateField = (idx: number, field: 'name' | 'category', value: string) => {
    setOcrCandidates((prev) =>
      prev.map((c, i) =>
        i === idx
          ? {
              ...c,
              [field]: value,
            }
          : c
      )
    );
  };

  const handleConfirmOcrCandidates = async () => {
    if (!trip) return;
    const toAdd = ocrCandidates.filter((_, idx) => selectedIndices.has(idx));
    const addedList = [...trip.places];
    let skippedDupes = 0;

    for (const candidate of toAdd) {
      const cleanedName = candidate.name.trim();
      if (!cleanedName) continue;
      const exists = addedList.some(
        (p) => p.name.trim().toLowerCase() === cleanedName.toLowerCase()
      );
      if (exists) {
        skippedDupes += 1;
        continue;
      }
      try {
        const added = await tripService.addPlace(trip.id, {
          name: cleanedName,
          category: candidate.category,
          neighborhood: candidate.verified_address || undefined,
          latitude: candidate.latitude ?? undefined,
          longitude: candidate.longitude ?? undefined,
          source: 'ocr',
        });
        addedList.push(added);
      } catch {
        skippedDupes += 1;
      }
    }

    setTrip({ ...trip, places: addedList });
    if (skippedDupes > 0) {
      setWarning(`Skipped ${skippedDupes} duplicate or already-added place(s).`);
    }
    setOcrOpen(false);
    setOcrCandidates([]);
    if (ocrPreviewUrl) {
      URL.revokeObjectURL(ocrPreviewUrl);
      setOcrPreviewUrl(null);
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
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', marginTop: '0.2rem' }}>
                <h1 className="h-2" style={{ margin: 0 }}>{trip.title}</h1>
                <span className="text-mono" style={{ color: 'var(--color-text-secondary)' }}>
                  {trip.destination} · {trip.days} {trip.days === 1 ? 'Day' : 'Days'}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setOcrError(null);
                  setOcrOpen(true);
                }}
              >
                <ScanText size={17} /> Upload screenshot (OCR)
              </button>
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

      <main className="container" style={{ flex: 1, paddingTop: '1.5rem', paddingBottom: '3.5rem' }}>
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
          <div className="planner-split">
            {/* Left Column: Places Management */}
            <section className="card" style={{ overflow: 'hidden' }}>
              <div style={{ padding: '1.125rem', borderBottom: '1px solid var(--color-border)', display: 'grid', gap: '0.875rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 className="h-3" style={{ margin: 0 }}>Confirmed Places</h2>
                  <span className="text-mono" style={{ color: 'var(--color-accent)' }}>
                    {filteredPlaces.length} {filteredPlaces.length === 1 ? 'PLACE' : 'PLACES'}
                  </span>
                </div>

                <form onSubmit={handleAddPlace} style={{ display: 'grid', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="text"
                      className="input"
                      placeholder={`Add a place in ${trip.destination}...`}
                      value={placeName}
                      onChange={(e) => setPlaceName(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    <select
                      className="select"
                      value={placeCategory}
                      onChange={(e) => setPlaceCategory(e.target.value as PlaceCategory)}
                      style={{ width: '125px' }}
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
                  </div>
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
                      No places yet. Add one manually above or upload a travel screenshot for OCR extraction.
                    </p>
                  )}
                </div>
              ) : (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {filteredPlaces.map((place, idx) => (
                    <li
                      key={place.id}
                      onClick={() => setSelectedPlaceId(place.id)}
                      style={{
                        padding: '0.875rem 1.125rem',
                        borderBottom: '1px solid var(--color-border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        cursor: 'pointer',
                        backgroundColor:
                          selectedPlaceId === place.id ? 'var(--color-accent-tint)' : 'transparent',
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
                            {place.category} · {place.source === 'ocr' ? 'From screenshot (OCR)' : place.source === 'nearby' ? 'From Nearby' : 'Manual'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Remove ${place.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleRemovePlace(place.id);
                        }}
                        style={{ padding: '0.35rem', color: 'var(--color-error)' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Right Column: Stable Interactive OpenStreetMap */}
            <section className="card" style={{ padding: '0.875rem', position: 'sticky', top: '80px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.75rem',
                  padding: '0 0.25rem',
                }}
              >
                <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>
                  {trip.destination} Map View
                </span>
                <span className="text-mono" style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                  OpenStreetMap · Verified Coordinates
                </span>
              </div>
              <LeafletMap
                center={DEFAULT_INDIA_CENTER}
                zoom={5}
                markers={mapMarkers}
                selectedMarkerId={selectedPlaceId}
                onSelectMarker={(id) => setSelectedPlaceId(Number(id))}
                height="560px"
              />
            </section>
          </div>
        )}
      </main>

      {/* Isolated OCR Screenshot Upload & Editable Candidate Review Modal */}
      <Modal
        open={ocrOpen}
        title="Extract places from travel screenshot (OCR)"
        onClose={() => setOcrOpen(false)}
        maxWidth="620px"
      >
        <div style={{ display: 'grid', gap: '1rem' }}>
          <p className="text-muted" style={{ margin: 0 }}>
            Upload a PNG, JPG, or WEBP screenshot. RapidOCR extracts visible place names so you can
            edit, verify, and confirm them before adding to your map.
          </p>

          {ocrError && <StatusBanner variant="error">{ocrError}</StatusBanner>}

          <div style={{ display: 'grid', gridTemplateColumns: ocrPreviewUrl ? '140px 1fr' : '1fr', gap: '1rem', alignItems: 'center' }}>
            {ocrPreviewUrl && (
              <img
                src={ocrPreviewUrl}
                alt="Uploaded screenshot preview"
                style={{
                  width: '140px',
                  height: '110px',
                  objectFit: 'cover',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-border)',
                }}
              />
            )}

            <label
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '1.25rem',
                borderRadius: 'var(--radius-md)',
                border: '1.5px dashed var(--color-border-strong)',
                backgroundColor: 'var(--color-bg)',
                cursor: 'pointer',
                textAlign: 'center',
              }}
            >
              <Upload size={20} style={{ color: 'var(--color-accent)' }} />
              <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>
                {ocrLoading ? 'Running OCR extraction...' : ocrPreviewUrl ? 'Choose a different screenshot' : 'Choose screenshot image'}
              </span>
              <span className="text-muted" style={{ fontSize: '0.75rem' }}>PNG, JPG, or WEBP up to 8 MB</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleOcrUpload}
                style={{ display: 'none' }}
                disabled={ocrLoading}
              />
            </label>
          </div>

          {ocrCandidates.length > 0 && (
            <div style={{ display: 'grid', gap: '0.625rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>Review & Edit Detected Places</span>
                <span className="badge badge-accent">{ocrEngine}</span>
              </div>

              <div style={{ maxHeight: '260px', overflowY: 'auto', display: 'grid', gap: '0.5rem' }}>
                {ocrCandidates.map((cand, idx) => {
                  const checked = selectedIndices.has(idx);
                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'auto 1fr auto',
                        gap: '0.625rem',
                        alignItems: 'center',
                        padding: '0.625rem 0.75rem',
                        borderRadius: 'var(--radius-md)',
                        border: `1px solid ${checked ? 'var(--color-accent)' : 'var(--color-border)'}`,
                        backgroundColor: checked ? 'var(--color-accent-tint)' : 'var(--color-surface)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => toggleCandidate(idx)}
                        aria-label={`Select ${cand.name}`}
                        style={{
                          width: '22px',
                          height: '22px',
                          borderRadius: '4px',
                          backgroundColor: checked ? 'var(--color-accent)' : 'transparent',
                          border: `1px solid ${checked ? 'var(--color-accent)' : 'var(--color-border-strong)'}`,
                          color: '#FFFFFF',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        {checked && <Check size={14} />}
                      </button>

                      <div style={{ display: 'grid', gap: '0.25rem' }}>
                        <input
                          type="text"
                          className="input"
                          value={cand.name}
                          onChange={(e) => updateCandidateField(idx, 'name', e.target.value)}
                          style={{ padding: '0.35rem 0.5rem', fontSize: '0.85rem' }}
                        />
                        <div className="text-muted" style={{ fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span>{Math.round(cand.confidence * 100)}% OCR</span>
                          {cand.verified_address && (
                            <span style={{ color: 'var(--color-success)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                              <CheckCircle2 size={12} /> Verified on map
                            </span>
                          )}
                        </div>
                      </div>

                      <select
                        className="select"
                        value={cand.category}
                        onChange={(e) => updateCandidateField(idx, 'category', e.target.value)}
                        style={{ width: '115px', padding: '0.35rem 0.5rem', fontSize: '0.8rem' }}
                      >
                        <option value="Landmark">Landmark</option>
                        <option value="Food">Food</option>
                        <option value="Museum">Museum</option>
                        <option value="Nature">Nature</option>
                        <option value="Market">Market</option>
                      </select>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', paddingTop: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setOcrOpen(false)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary" onClick={handleConfirmOcrCandidates}>
                  Add {selectedIndices.size} confirmed places
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

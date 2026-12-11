import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, MapPin, Plus, Route, Trash2, Upload } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { StatusBanner } from '@/components/common/StatusBanner';
import { tripService } from '@/services/tripService';
import { OcrCandidate, PlaceCategory, Trip } from '@/types';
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
  const [addFeedback, setAddFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [confirmingName, setConfirmingName] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrEngine, setOcrEngine] = useState<string>('');
  const [ocrCandidates, setOcrCandidates] = useState<OcrCandidate[]>([]);
  const [ocrRawLines, setOcrRawLines] = useState<string[]>([]);
  const [ocrNotice, setOcrNotice] = useState<string | null>(null);
  const [ocrWarning, setOcrWarning] = useState<string | null>(null);
  const [ocrPreviewUrl, setOcrPreviewUrl] = useState<string | null>(null);
  const [ocrFileName, setOcrFileName] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl);
    };
  }, [ocrPreviewUrl]);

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
    if (!trip || adding) return;
    const trimmed = placeName.trim();
    setError(null);
    setWarning(null);
    setAddFeedback(null);

    if (trimmed.length < 2) {
      setAddFeedback({ kind: 'error', text: 'Please enter a place name (at least 2 characters).' });
      return;
    }

    const duplicate = trip.places.some(
      (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      setAddFeedback({ kind: 'error', text: `"${trimmed}" is already in your confirmed places list.` });
      return;
    }

    setAdding(true);
    try {
      const added = await tripService.addPlace(trip.id, {
        name: trimmed,
        category: placeCategory,
        source: 'manual',
      });
      setTrip((prev) => (prev ? { ...prev, places: [...prev.places, added] } : prev));
      setPlaceName('');
      if (activeCategory !== 'All' && activeCategory !== added.category) {
        setActiveCategory('All');
      }
      setAddFeedback({ kind: 'success', text: `Added "${added.name}" to your trip.` });
    } catch (err) {
      setAddFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to add place right now.',
      });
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
    setError(null);
    setWarning(null);
    setOcrNotice(null);
    setOcrWarning(null);

    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    const hasAllowedExt = /\.(png|jpe?g|webp)$/i.test(file.name);
    if ((!file.type && !hasAllowedExt) || (file.type && !allowedTypes.includes(file.type))) {
      setError('Unsupported file format. Please upload a PNG, JPG, or WEBP image.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Image file must be 8 MB or smaller.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl);
    setOcrPreviewUrl(URL.createObjectURL(file));
    setOcrFileName(file.name);
    setOcrLoading(true);
    try {
      const res = await tripService.extractPlacesFromScreenshot(trip.id, file);
      setOcrEngine(res.engine);
      setOcrCandidates(res.candidates);
      setOcrRawLines(res.raw_text_lines);
      if (res.candidates.length === 0) {
        setOcrWarning(
          res.note ||
            'No places or landmarks were detected in that image. Try a clearer screenshot/photo or add places manually.'
        );
      } else {
        setOcrNotice(`Extracted ${res.candidates.length} candidate places using ${res.engine}. Review and confirm the ones you want to add.`);
      }
    } catch (err) {
      setOcrWarning(err instanceof Error ? err.message : 'OCR extraction failed.');
    } finally {
      setOcrLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmOcrCandidate = async (cand: OcrCandidate) => {
    if (!trip || confirmingName) return;
    const duplicate = trip.places.some((p) => p.name.trim().toLowerCase() === cand.name.trim().toLowerCase());
    if (duplicate) {
      setAddFeedback({ kind: 'error', text: `"${cand.name}" is already in your confirmed places list.` });
      return;
    }
    setConfirmingName(cand.name);
    setAddFeedback(null);
    try {
      const added = await tripService.addPlace(trip.id, {
        name: cand.name,
        category: cand.category,
        neighborhood: cand.verified_address || undefined,
        source: 'ocr',
        latitude: cand.latitude ?? undefined,
        longitude: cand.longitude ?? undefined,
      });
      setTrip((prev) => (prev ? { ...prev, places: [...prev.places, added] } : prev));
      setOcrCandidates((prev) => prev.filter((c) => c.name !== cand.name));
      setAddFeedback({ kind: 'success', text: `Added "${added.name}" from image extraction.` });
    } catch (err) {
      setAddFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to add extracted place.',
      });
    } finally {
      setConfirmingName(null);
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

        {loading ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <p className="text-muted" style={{ margin: 0 }}>Loading Trip Planner...</p>
          </div>
        ) : !trip ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <h2 className="h-3" style={{ margin: '0 0 0.5rem' }}>Trip not found</h2>
            <p className="text-muted" style={{ marginBottom: '1.25rem' }}>
              We could not load this trip planner. Return to your trips list to pick another trip.
            </p>
            <Link to="/trips" className="btn btn-primary btn-sm">Back to My Trips</Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '1.25rem' }}>
          <section className="card" style={{ padding: '1.25rem', display: 'grid', gap: '0.875rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <h2 className="h-3" style={{ margin: 0 }}>Extract Places from Travel Screenshot (OCR)</h2>
                <p className="text-muted" style={{ margin: '0.2rem 0 0', fontSize: '0.8125rem' }}>
                  Upload a PNG, JPG, or WEBP travel screenshot or landmark photo to extract place names automatically.
                </p>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleOcrUpload}
                  style={{ display: 'none' }}
                  id="ocr-upload-input"
                />
                <label htmlFor="ocr-upload-input" className="btn btn-secondary btn-sm" style={{ cursor: ocrLoading ? 'wait' : 'pointer' }}>
                  <Upload size={15} /> {ocrLoading ? 'Extracting places...' : 'Upload screenshot'}
                </label>
              </div>
            </div>

            {ocrNotice && <StatusBanner variant="success">{ocrNotice}</StatusBanner>}
            {ocrWarning && <StatusBanner variant="warning">{ocrWarning}</StatusBanner>}

            {ocrPreviewUrl && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', padding: '0.625rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--color-bg)' }}>
                <img
                  src={ocrPreviewUrl}
                  alt={ocrFileName || 'Uploaded travel screenshot'}
                  style={{ width: '96px', height: '72px', objectFit: 'cover', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 500, fontSize: '0.85rem' }}>{ocrFileName}</div>
                  <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                    {ocrLoading ? 'Running OCR extraction...' : `Processed for ${trip.destination}`}
                  </div>
                </div>
              </div>
            )}

            {ocrCandidates.length > 0 && (
              <div style={{ display: 'grid', gap: '0.5rem' }}>
                <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                  Engine: {ocrEngine} · Raw lines detected: {ocrRawLines.length}
                </div>
                {ocrCandidates.map((cand, index) => (
                  <div
                    key={`${cand.name}-${cand.raw_line}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                      padding: '0.625rem 0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--color-bg)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>{cand.name}</span>
                        {index === 0 ? (
                          <span className="badge badge-accent">Top match</span>
                        ) : (
                          <span className="badge">Alternative</span>
                        )}
                        <span className="badge">{cand.category}</span>
                        <span className="badge text-mono">{Math.round(cand.confidence * 100)}%</span>
                      </div>
                      <div className="text-muted" style={{ fontSize: '0.75rem', marginTop: '0.15rem' }}>
                        {cand.verified_address
                          ? `Verified: ${cand.verified_address}`
                          : 'Unverified text match — will geocode against destination when confirmed.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => void handleConfirmOcrCandidate(cand)}
                      disabled={confirmingName === cand.name}
                      style={{ flexShrink: 0 }}
                    >
                      <Check size={14} /> {confirmingName === cand.name ? 'Adding...' : 'Confirm'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '1.25rem', borderBottom: '1px solid var(--color-border)', display: 'grid', gap: '0.875rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 className="h-3" style={{ margin: 0 }}>Confirmed Places</h2>
                <span className="text-mono" style={{ color: 'var(--color-accent)' }}>
                  {filteredPlaces.length} {filteredPlaces.length === 1 ? 'PLACE' : 'PLACES'}
                </span>
              </div>

              <form onSubmit={handleAddPlace} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }} noValidate>
                <input
                  type="text"
                  className="input"
                  aria-label="Place name"
                  placeholder={`Add a place in ${trip.destination}...`}
                  value={placeName}
                  onChange={(e) => setPlaceName(e.target.value)}
                  style={{ flex: '1 1 240px' }}
                />
                <select
                  className="select"
                  aria-label="Place category"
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
                  <Plus size={16} /> {adding ? 'Adding...' : 'Add'}
                </button>
              </form>

              {addFeedback && (
                <StatusBanner variant={addFeedback.kind === 'success' ? 'success' : 'error'}>
                  {addFeedback.text}
                </StatusBanner>
              )}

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
          </div>
        )}
      </main>
    </div>
  );
};

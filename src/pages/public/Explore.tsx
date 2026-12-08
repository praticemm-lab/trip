import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Search, MapPin, Calendar, ArrowRight, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PublicNavbar } from '@/components/navigation/PublicNavbar';
import { PublicFooter } from '@/components/navigation/PublicFooter';
import { NextPageBanner } from '@/components/navigation/NextPageBanner';
import { TiltCard } from '@/components/animations/TiltCard';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { useAuth } from '@/features/auth/AuthContext';
import { EXPLORE_PLACES, ExplorePlaceItem } from '@/utils/destinations';
import { savePendingTrip } from '@/utils/pendingTrip';
import { formatInr } from '@/utils/format';

const OneDayWorld = lazy(() => import('@/components/3d/OneDayWorld'));

const CATEGORIES = ['All', 'Mountains', 'Beaches', 'Heritage', 'Nature'] as const;

export const Explore: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [selectedPlace, setSelectedPlace] = useState<ExplorePlaceItem | null>(null);

  // Open detail panel automatically when ?place=<name> is passed
  useEffect(() => {
    const placeParam = searchParams.get('place');
    if (placeParam) {
      const match = EXPLORE_PLACES.find(
        (p) => p.name.toLowerCase() === placeParam.trim().toLowerCase()
      );
      if (match) setSelectedPlace(match);
    }
  }, [searchParams]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXPLORE_PLACES.filter((item) => {
      const matchesCat = category === 'All' || item.type === category;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.state.toLowerCase().includes(q) ||
        item.highlights.some((h) => h.toLowerCase().includes(q));
      return matchesCat && matchesQuery;
    });
  }, [query, category]);

  const handlePlanTrip = (place: ExplorePlaceItem) => {
    savePendingTrip({ destination: place.name, days: place.suggestedDays });
    if (user) {
      navigate(`/trips/new?destination=${encodeURIComponent(place.name)}&days=${place.suggestedDays}`);
    } else {
      navigate(`/login?destination=${encodeURIComponent(place.name)}&days=${place.suggestedDays}`);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <PublicNavbar />

      {/* Shared 3D rotating map with glowing pins */}
      <div aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', opacity: 0.25 }}>
        <Suspense fallback={null}>
          <OneDayWorld mode="explore" />
        </Suspense>
      </div>

      <main style={{ flex: 1, paddingTop: '6.5rem', paddingBottom: '2rem', position: 'relative', zIndex: 2 }}>
        <div className="container">
          <div style={{ maxWidth: '640px', marginBottom: '2.25rem' }}>
            <span className="eyebrow">Explore Destinations</span>
            <h1 className="h-1" style={{ margin: '0.4rem 0 0.75rem' }}>
              Find your next place.
            </h1>
            <p className="text-lead" style={{ margin: 0 }}>
              Search across mountains, beaches, heritage cities, and nature retreats. Click any card
              to inspect highlights and start planning.
            </p>
          </div>

          {/* Search & Category Filter */}
          <div
            className="card"
            style={{
              padding: '1.125rem 1.25rem',
              marginBottom: '2rem',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '1rem',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '400px' }}>
              <Search
                size={18}
                style={{
                  position: 'absolute',
                  left: '0.875rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--color-text-secondary)',
                }}
              />
              <input
                type="search"
                className="input"
                placeholder="Search Manali, Alleppey, Jaipur, Goa, Hampi, Coorg..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                style={{ paddingLeft: '2.5rem' }}
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`btn btn-sm ${category === cat ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ borderRadius: '9999px' }}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Inline Detail Panel when a place is clicked or passed via ?place= */}
          <AnimatePresence>
            {selectedPlace && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25 }}
                className="card"
                style={{
                  padding: '1.75rem',
                  marginBottom: '2rem',
                  borderColor: 'var(--color-accent)',
                  boxShadow: 'var(--shadow-md)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '1rem' }}>
                  <div>
                    <span className="badge badge-accent">{selectedPlace.type}</span>
                    <h2 className="h-2" style={{ margin: '0.4rem 0 0.25rem' }}>
                      {selectedPlace.name}, {selectedPlace.state}
                    </h2>
                    <p className="text-muted" style={{ margin: 0 }}>{selectedPlace.summary}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close place details"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setSelectedPlace(null);
                      if (searchParams.has('place')) {
                        searchParams.delete('place');
                        setSearchParams(searchParams);
                      }
                    }}
                  >
                    <X size={18} />
                  </button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem', marginBottom: '1.25rem', fontSize: '0.875rem' }}>
                  <span><strong>Highlights:</strong> {selectedPlace.highlights.join(', ')}</span>
                  <span><strong>Good time:</strong> {selectedPlace.goodTime}</span>
                  <span><strong>Suggested:</strong> {selectedPlace.suggestedDays} days · {formatInr(selectedPlace.estimatedBudgetInr)}</span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <MagneticButton onClick={() => handlePlanTrip(selectedPlace)} className="btn btn-pill-glow">
                    <span>Plan this trip</span>
                    <ArrowRight size={16} />
                  </MagneticButton>
                  <Link to="/features" className="btn btn-secondary" style={{ borderRadius: '9999px' }}>
                    See how planning works
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {filtered.length === 0 ? (
            <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
              <h2 className="h-3" style={{ margin: '0 0 0.5rem' }}>No matching places found</h2>
              <p className="text-muted" style={{ marginBottom: '1rem' }}>
                Try another search term or reset the category filter.
              </p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setQuery('');
                  setCategory('All');
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <motion.div layout className="grid-3">
              {filtered.map((dest) => {
                const isSelected = selectedPlace?.id === dest.id;
                return (
                  <motion.div layout key={dest.id}>
                    <TiltCard
                      className="card"
                      style={{
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        height: '100%',
                        borderColor: isSelected ? 'var(--color-accent)' : undefined,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedPlace(dest)}
                        style={{
                          all: 'unset',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          flex: 1,
                        }}
                      >
                        <div style={{ position: 'relative', height: '200px', backgroundColor: 'var(--color-bg-secondary)' }}>
                          <img
                            src={dest.imageUrl}
                            alt={`${dest.name}, ${dest.state}`}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            loading="lazy"
                          />
                          <span
                            className="badge badge-accent"
                            style={{ position: 'absolute', top: '0.875rem', left: '0.875rem', backgroundColor: '#FFFFFF' }}
                          >
                            {dest.type}
                          </span>
                        </div>

                        <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', flex: 1, gap: '0.65rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                            <h2 className="h-3" style={{ margin: 0 }}>{dest.name}</h2>
                            <span className="text-mono" style={{ color: 'var(--color-accent)' }}>
                              {dest.suggestedDays} days
                            </span>
                          </div>

                          <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <MapPin size={14} /> {dest.state}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <Calendar size={14} /> {dest.goodTime}
                            </span>
                          </div>

                          <p className="text-muted" style={{ margin: 0, flex: 1 }}>
                            {dest.highlights.join(' · ')}
                          </p>
                        </div>
                      </button>

                      <div style={{ padding: '0 1.25rem 1.25rem' }}>
                        <button
                          type="button"
                          onClick={() => handlePlanTrip(dest)}
                          className="btn btn-secondary btn-sm"
                          style={{ width: '100%', justifyContent: 'space-between', borderRadius: '9999px' }}
                        >
                          <span>Plan this trip</span>
                          <ArrowRight size={15} />
                        </button>
                      </div>
                    </TiltCard>
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </div>

        <NextPageBanner
          eyebrow="Next in the Journey"
          title="See how RAAHI builds your itinerary"
          description="Explore AI day-wise scheduling, screenshot OCR capture, budgets, and interactive maps."
          to="/features"
          ctaLabel="View Features"
        />
      </main>

      <PublicFooter />
    </div>
  );
};

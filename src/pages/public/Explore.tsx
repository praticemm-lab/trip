import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Search, MapPin, Calendar, ArrowRight, X, IndianRupee } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PublicNavbar } from '@/components/navigation/PublicNavbar';
import { PublicFooter } from '@/components/navigation/PublicFooter';
import { NextPageBanner } from '@/components/navigation/NextPageBanner';
import { CartographyBackdrop } from '@/components/3d/CartographyBackdrop';
import { TiltCard } from '@/components/animations/TiltCard';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { useAuth } from '@/features/auth/AuthContext';
import { EXPLORE_PLACES, ExplorePlaceItem } from '@/utils/destinations';
import { savePendingTrip } from '@/utils/pendingTrip';
import { formatInr } from '@/utils/format';

const CATEGORIES = ['All', 'Mountains', 'Nature', 'Heritage', 'Beaches'] as const;

export const Explore: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [selectedPlace, setSelectedPlace] = useState<ExplorePlaceItem | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const placeParam = searchParams.get('place');
    if (placeParam) {
      const match = EXPLORE_PLACES.find(
        (p) =>
          p.name.toLowerCase() === placeParam.trim().toLowerCase() ||
          p.id.toLowerCase() === placeParam.trim().toLowerCase()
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
      navigate(`/register?destination=${encodeURIComponent(place.name)}&days=${place.suggestedDays}`);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <PublicNavbar />
      <CartographyBackdrop />

      <main style={{ flex: 1, paddingTop: '6.75rem', paddingBottom: '2rem', position: 'relative', zIndex: 2 }}>
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
            <div style={{ maxWidth: '640px' }}>
              <span className="badge badge-amber text-mono" style={{ marginBottom: '0.5rem' }}>Explore India</span>
              <h1 className="h-1" style={{ margin: '0.25rem 0 0.75rem' }}>
                Find your next place across India.
              </h1>
              <p className="text-lead" style={{ margin: 0 }}>
                Search curated Indian mountain, nature, heritage, and beach circuits. Inspect estimated budgets and start planning in one click.
              </p>
            </div>
            <span className="text-mono text-muted" style={{ fontSize: '0.82rem' }}>
              Showing {filtered.length} of {EXPLORE_PLACES.length} destinations
            </span>
          </div>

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
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px' }}>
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
                aria-label="Search destinations"
                placeholder="Search by place name, state, or highlight..."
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

          <AnimatePresence>
            {selectedPlace && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="card"
                style={{
                  padding: '1.75rem',
                  marginBottom: '2rem',
                  borderColor: 'var(--color-accent)',
                  boxShadow: 'var(--shadow-lg)',
                  background: 'linear-gradient(135deg, #FFFFFF 0%, #FAF9F6 100%)',
                }}
              >
                <div className="grid-2" style={{ gap: '1.75rem', alignItems: 'center' }}>
                  <div style={{ borderRadius: '12px', overflow: 'hidden', height: '220px', backgroundColor: 'var(--color-bg-secondary)' }}>
                    {!brokenImages[selectedPlace.id] ? (
                      <img
                        src={selectedPlace.imageUrl}
                        alt={`${selectedPlace.name}, ${selectedPlace.state}`}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={() => setBrokenImages((prev) => ({ ...prev, [selectedPlace.id]: true }))}
                      />
                    ) : (
                      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--gradient-teal)', color: '#FFFFFF', fontFamily: 'var(--font-heading)', fontSize: '1.5rem' }}>
                        {selectedPlace.name}
                      </div>
                    )}
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '0.75rem' }}>
                      <div>
                        <span className="badge badge-amber">{selectedPlace.type}</span>
                        <h2 className="h-2" style={{ margin: '0.45rem 0 0.25rem' }}>
                          {selectedPlace.name}, {selectedPlace.state}
                        </h2>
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

                    <p className="text-muted" style={{ margin: '0 0 1rem' }}>{selectedPlace.summary}</p>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem', padding: '0.85rem', borderRadius: '10px', backgroundColor: 'var(--color-bg)', border: '1px solid var(--color-border)' }}>
                      <div>
                        <div className="eyebrow" style={{ fontSize: '0.65rem' }}>Suggested Stay</div>
                        <div className="text-mono" style={{ fontWeight: 600 }}>{selectedPlace.suggestedDays} days</div>
                      </div>
                      <div>
                        <div className="eyebrow" style={{ fontSize: '0.65rem' }}>Est. Budget</div>
                        <div className="text-mono" style={{ fontWeight: 600 }}>{formatInr(selectedPlace.estimatedBudgetInr)}</div>
                      </div>
                      <div>
                        <div className="eyebrow" style={{ fontSize: '0.65rem' }}>Best Season</div>
                        <div style={{ fontWeight: 500, fontSize: '0.85rem' }}>{selectedPlace.goodTime}</div>
                      </div>
                    </div>

                    <div style={{ fontSize: '0.875rem', marginBottom: '1.25rem' }}>
                      <strong>Key Highlights:</strong> {selectedPlace.highlights.join(' · ')}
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
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {filtered.length === 0 ? (
            <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
              <h2 className="h-3" style={{ margin: '0 0 0.5rem' }}>No places found. Try another search.</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ marginTop: '0.75rem' }}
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
                        <div style={{ position: 'relative', height: '205px', background: 'var(--gradient-teal)', overflow: 'hidden' }}>
                          {!brokenImages[dest.id] ? (
                            <motion.img
                              whileHover={{ scale: 1.04 }}
                              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                              src={dest.imageUrl}
                              alt={`${dest.name}, ${dest.state}`}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              loading="lazy"
                              onError={() => setBrokenImages((prev) => ({ ...prev, [dest.id]: true }))}
                            />
                          ) : (
                            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', fontFamily: 'var(--font-heading)', fontSize: '1.35rem' }}>
                              {dest.name}
                            </div>
                          )}
                          <span
                            className="badge"
                            style={{ position: 'absolute', top: '0.875rem', left: '0.875rem', backgroundColor: 'rgba(255,255,255,0.95)', color: 'var(--color-deep-teal)' }}
                          >
                            {dest.type}
                          </span>
                          <span
                            className="badge badge-amber text-mono"
                            style={{ position: 'absolute', bottom: '0.875rem', right: '0.875rem' }}
                          >
                            <IndianRupee size={11} /> {dest.estimatedBudgetInr.toLocaleString('en-IN')}
                          </span>
                        </div>

                        <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', flex: 1, gap: '0.6rem' }}>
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
          eyebrow="Next Page"
          title="Everything your trip needs"
          description="See how day-wise itineraries, cost estimates, nearby places, and 2FA security work."
          to="/features"
          ctaLabel="Go to Features"
        />
      </main>

      <PublicFooter />
    </div>
  );
};

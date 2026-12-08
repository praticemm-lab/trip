import React, { Suspense, lazy } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { PublicNavbar } from '@/components/navigation/PublicNavbar';
import { PublicFooter } from '@/components/navigation/PublicFooter';
import { NextPageBanner } from '@/components/navigation/NextPageBanner';
import { TiltCard } from '@/components/animations/TiltCard';
import { MagneticButton } from '@/components/animations/MagneticButton';

const OneDayWorld = lazy(() => import('@/components/3d/OneDayWorld'));

const ROAD_MILESTONES = [
  {
    step: '01',
    title: 'Collect what caught your eye',
    text: 'Keep place names from articles, personal notes, and screenshots inside a single trip instead of scattered folders.',
  },
  {
    step: '02',
    title: 'Verify locations on real maps',
    text: 'Each place is geocoded to coordinates in India so you can see where stops sit relative to one another.',
  },
  {
    step: '03',
    title: 'Balance days automatically',
    text: 'The planner groups stops across your selected days by proximity and category so days feel practical, not rushed.',
  },
  {
    step: '04',
    title: 'Refine and save for travel',
    text: 'Reorder stops, move items between days, and keep your finalised schedule in your dashboard.',
  },
];

export const About: React.FC = () => {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <PublicNavbar />

      <div aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', opacity: 0.2 }}>
        <Suspense fallback={null}>
          <OneDayWorld mode="about" />
        </Suspense>
      </div>

      <main style={{ flex: 1, paddingTop: '6.5rem', paddingBottom: '2rem', position: 'relative', zIndex: 2 }}>
        <div className="container" style={{ maxWidth: '960px' }}>
          <div style={{ marginBottom: '3rem' }}>
            <span className="eyebrow">About Us</span>
            <h1 className="h-1" style={{ margin: '0.4rem 0 1rem' }}>
              Making trip planning simple.
            </h1>
            <p className="text-lead" style={{ margin: 0 }}>
              Planning a multi-day trip often takes hours across map tabs, saved screenshots, and
              disconnected notes. RAAHI brings those pieces into one structured workflow.
            </p>
          </div>

          {/* Problem & Approach */}
          <div className="grid-2" style={{ marginBottom: '3rem' }}>
            <TiltCard className="card" style={{ padding: '1.75rem' }}>
              <span className="eyebrow">The Problem</span>
              <h2 className="h-3" style={{ margin: '0.45rem 0 0.65rem' }}>
                Planning takes hours across many sites
              </h2>
              <p className="text-muted" style={{ margin: 0 }}>
                Travellers save places across social posts, blogs, and maps, then spend evenings
                manually checking distances and copying names into spreadsheets. Generic travel sites
                push preset lists instead of the places you personally chose.
              </p>
            </TiltCard>

            <TiltCard className="card" style={{ padding: '1.75rem' }}>
              <span className="eyebrow">Our Approach</span>
              <h2 className="h-3" style={{ margin: '0.45rem 0 0.65rem' }}>
                Start from your places, finish with a clear plan
              </h2>
              <p className="text-muted" style={{ margin: 0 }}>
                RAAHI anchors every itinerary around your chosen destination, dates, and confirmed
                places—whether typed manually, discovered nearby, or extracted from screenshots.
              </p>
            </TiltCard>
          </div>

          {/* How the AI builds a plan + What we value */}
          <div className="grid-2" style={{ marginBottom: '3.5rem' }}>
            <div className="card" style={{ padding: '1.75rem' }}>
              <span className="eyebrow">How the AI Builds a Plan</span>
              <h2 className="h-3" style={{ margin: '0.45rem 0 0.65rem' }}>
                Proximity, pacing, and editable structure
              </h2>
              <p className="text-muted" style={{ margin: 0 }}>
                Once your places are confirmed and geocoded, the itinerary engine distributes them
                across your available days while considering category balance and geographic proximity.
                You always keep full control to reorder or move any stop.
              </p>
            </div>

            <div className="card" style={{ padding: '1.75rem' }}>
              <span className="eyebrow">What We Value</span>
              <h2 className="h-3" style={{ margin: '0.45rem 0 0.65rem' }}>
                Clarity, accuracy, and account safety
              </h2>
              <p className="text-muted" style={{ margin: 0 }}>
                Real coordinates over guesswork, honest feedback when an external service is
                unavailable, and strong protection for your saved trips with two-factor authentication.
              </p>
            </div>
          </div>

          {/* Winding 3D Road Timeline */}
          <section className="card" style={{ padding: '2.25rem', marginBottom: '2.5rem' }}>
            <span className="eyebrow">The Planning Road</span>
            <h2 className="h-2" style={{ margin: '0.35rem 0 1.75rem' }}>
              From first idea to saved itinerary
            </h2>

            <div style={{ display: 'grid', gap: '1.25rem' }}>
              {ROAD_MILESTONES.map((m, idx) => (
                <div
                  key={m.step}
                  style={{
                    display: 'flex',
                    gap: '1.25rem',
                    alignItems: 'flex-start',
                    padding: '1.125rem',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--color-bg)',
                    border: '1px solid var(--color-border)',
                    marginLeft: idx % 2 === 1 ? '1.5rem' : '0',
                  }}
                >
                  <span
                    className="text-mono"
                    style={{
                      padding: '0.25rem 0.6rem',
                      borderRadius: '9999px',
                      backgroundColor: 'var(--color-accent)',
                      color: '#FFFFFF',
                      fontSize: '0.78rem',
                      flexShrink: 0,
                    }}
                  >
                    {m.step}
                  </span>
                  <div style={{ flex: 1 }}>
                    <h3 className="h-3" style={{ margin: '0 0 0.25rem' }}>{m.title}</h3>
                    <p className="text-muted" style={{ margin: 0 }}>{m.text}</p>
                  </div>
                  <CheckCircle2 size={18} style={{ color: 'var(--color-accent)', flexShrink: 0, marginTop: '2px' }} />
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.75rem', flexWrap: 'wrap' }}>
              <MagneticButton to="/features" className="btn btn-primary btn-sm" style={{ borderRadius: '9999px' }}>
                <span>Explore Features</span>
                <ArrowRight size={15} />
              </MagneticButton>
              <MagneticButton to="/contact" className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                <span>Contact Us</span>
              </MagneticButton>
            </div>
          </section>
        </div>

        <NextPageBanner
          eyebrow="Next in the Journey"
          title="Have a question or feedback?"
          description="Send us a message directly or browse common answers."
          to="/contact"
          ctaLabel="Go to Contact"
        />
      </main>

      <PublicFooter />
    </div>
  );
};

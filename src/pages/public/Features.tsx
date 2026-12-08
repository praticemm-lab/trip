import React, { Suspense, lazy, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  FolderKanban,
  IndianRupee,
  MapPin,
  ScanText,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { PublicNavbar } from '@/components/navigation/PublicNavbar';
import { PublicFooter } from '@/components/navigation/PublicFooter';
import { NextPageBanner } from '@/components/navigation/NextPageBanner';
import { TiltCard } from '@/components/animations/TiltCard';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { useAuth } from '@/features/auth/AuthContext';

const OneDayWorld = lazy(() => import('@/components/3d/OneDayWorld'));

const FEATURE_SECTIONS = [
  {
    icon: Sparkles,
    eyebrow: 'AI Day-Wise Itinerary',
    title: 'Structured daily plans from your confirmed places',
    description:
      'Instead of pushing generic tourist checklists, RAAHI takes the exact places you confirmed and arranges them across your travel days. It balances geographic proximity and category variety, and falls back cleanly to deterministic proximity scheduling if the AI quota is reached.',
    cta: 'Try it',
    to: '/register',
    visualTitle: 'Day 1 → Day 3 Sequencing',
    visualMeta: 'Gemini AI + Proximity Engine',
  },
  {
    icon: SlidersHorizontal,
    eyebrow: 'Personal Preferences',
    title: 'Tailored to your dates, pace, and interests',
    description:
      'Choose your start and end dates to calculate trip duration automatically, then add preferences such as heritage forts, local food, or relaxed mornings. Every generated itinerary stays fully editable with drag-and-drop reordering and day switching.',
    cta: 'View destinations',
    to: '/explore',
    visualTitle: 'Start / End Date Sync',
    visualMeta: 'Auto-trims excess days',
  },
  {
    icon: IndianRupee,
    eyebrow: 'Budget View',
    title: 'Clear INR trip budgets alongside your schedule',
    description:
      'Set an estimated INR budget when creating a trip and review destination estimates while exploring. Your budget stays attached to your trip overview so every plan stays grounded.',
    cta: 'Try it',
    to: '/register',
    visualTitle: 'INR Budget Tracking',
    visualMeta: 'Stored per trip',
  },
  {
    icon: ScanText,
    eyebrow: 'Screenshot OCR Capture',
    title: 'Turn saved travel screenshots into map-verified places',
    description:
      'Upload PNG, JPG, or WEBP screenshots of travel posts or notes. RapidOCR extracts candidate place names so you can edit them, check map verification, and confirm them without disturbing your map view.',
    cta: 'Try it',
    to: '/register',
    visualTitle: 'RapidOCR Extraction',
    visualMeta: 'Edit & verify before adding',
  },
  {
    icon: MapPin,
    eyebrow: 'OpenStreetMap & Nearby Search',
    title: 'Verified coordinates and real Haversine distances',
    description:
      'Inspect every trip stop on an interactive Leaflet OpenStreetMap with colour-coded daily routes. Discover genuinely nearby landmarks, restaurants, museums, and parks sorted closest-first from your location or a searched city.',
    cta: 'View destinations',
    to: '/explore',
    visualTitle: 'Interactive Map Pins',
    visualMeta: 'Sorted by real km distance',
  },
  {
    icon: FolderKanban,
    eyebrow: 'Saved Trips & Security',
    title: 'Manage upcoming, draft, and completed trips safely',
    description:
      'Access all your saved trips from a central dashboard, edit dates or titles, and delete trips permanently with confirmation. Accounts are protected with bcrypt password hashing and Google Authenticator TOTP two-factor authentication.',
    cta: 'Try it',
    to: '/register',
    visualTitle: 'Dashboard + TOTP 2FA',
    visualMeta: 'Encrypted secrets & recovery codes',
  },
];

const FAQS = [
  {
    q: 'How does RAAHI build my day-wise itinerary?',
    a: 'You create a trip with your destination and dates, add places manually, from Nearby Places, or via screenshot OCR, and click Generate Itinerary. Gemini AI (with a deterministic proximity fallback) arranges your confirmed stops into day-wise cards.',
  },
  {
    q: 'Can I edit the itinerary after it is generated?',
    a: 'Yes. On the Itinerary View page you can drag and drop stops, move places between days, remove items, and save or discard changes with an unsaved-changes indicator.',
  },
  {
    q: 'What happens if I reduce my trip dates or number of days?',
    a: 'Updating start or end dates recalculates your trip duration automatically and trims any excess itinerary days beyond the new duration.',
  },
  {
    q: 'How does Google Authenticator 2FA work?',
    a: 'During sign-up you scan a QR code in Google Authenticator and verify a 6-digit code to activate 2FA and receive one-time recovery codes. Subsequent email/password logins require a 6-digit code before opening the dashboard.',
  },
];

export const Features: React.FC = () => {
  const { user } = useAuth();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <PublicNavbar />

      <div aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', opacity: 0.22 }}>
        <Suspense fallback={null}>
          <OneDayWorld mode="features" />
        </Suspense>
      </div>

      <main style={{ flex: 1, paddingTop: '6.5rem', paddingBottom: '2rem', position: 'relative', zIndex: 2 }}>
        <div className="container">
          <div style={{ maxWidth: '680px', marginBottom: '3.5rem' }}>
            <span className="eyebrow">Features</span>
            <h1 className="h-1" style={{ margin: '0.4rem 0 0.875rem' }}>
              Everything your trip needs.
            </h1>
            <p className="text-lead" style={{ margin: 0 }}>
              Every tool in RAAHI is built around moving cleanly from scattered ideas to a saved,
              editable day-wise route.
            </p>
          </div>

          {/* Alternating Left / Right Sections */}
          <div style={{ display: 'grid', gap: '3rem', marginBottom: '4.5rem' }}>
            {FEATURE_SECTIONS.map((feat, idx) => {
              const Icon = feat.icon;
              const isReversed = idx % 2 === 1;
              const targetTo = feat.to === '/register' && user ? '/trips/new' : feat.to;

              return (
                <div
                  key={feat.eyebrow}
                  className="grid-2"
                  style={{ gap: '2.5rem', alignItems: 'center' }}
                >
                  <div style={{ order: isReversed ? 2 : 1 }}>
                    <span className="eyebrow">{feat.eyebrow}</span>
                    <h2 className="h-2" style={{ margin: '0.4rem 0 0.75rem' }}>{feat.title}</h2>
                    <p className="text-body" style={{ color: 'var(--color-text-secondary)', marginBottom: '1.25rem' }}>
                      {feat.description}
                    </p>
                    <MagneticButton to={targetTo} className="btn btn-primary btn-sm" style={{ borderRadius: '9999px' }}>
                      <span>{feat.cta}</span>
                      <ArrowRight size={15} />
                    </MagneticButton>
                  </div>

                  <div style={{ order: isReversed ? 1 : 2 }}>
                    <TiltCard
                      className="card"
                      style={{
                        padding: '2rem',
                        backgroundColor: 'rgba(255, 255, 255, 0.9)',
                        backdropFilter: 'blur(8px)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '1.25rem',
                      }}
                    >
                      <div
                        style={{
                          width: '56px',
                          height: '56px',
                          borderRadius: 'var(--radius-lg)',
                          backgroundColor: 'var(--color-accent-tint)',
                          color: 'var(--color-accent)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Icon size={26} />
                      </div>
                      <div>
                        <div className="h-3" style={{ marginBottom: '0.25rem' }}>{feat.visualTitle}</div>
                        <div className="text-mono" style={{ color: 'var(--color-accent)', fontSize: '0.8rem' }}>
                          {feat.visualMeta}
                        </div>
                      </div>
                    </TiltCard>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Three-step flow */}
          <section className="card" style={{ padding: '2.25rem', marginBottom: '4rem' }}>
            <span className="eyebrow">Three-Step Flow</span>
            <h2 className="h-2" style={{ margin: '0.35rem 0 1.5rem' }}>How a trip is built</h2>
            <div className="grid-3">
              {[
                { step: '01', title: 'Choose destination & dates', desc: 'Create your trip with destination, start/end dates, and INR budget.' },
                { step: '02', title: 'Add & verify places', desc: 'Type places, pick nearby spots, or extract candidates from screenshots.' },
                { step: '03', title: 'Generate & refine', desc: 'Review your day-wise schedule, reorder stops, and save to your dashboard.' },
              ].map((s) => (
                <div key={s.step} style={{ padding: '1.25rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--color-bg)' }}>
                  <span className="text-mono" style={{ color: 'var(--color-accent)', fontWeight: 600 }}>Step {s.step}</span>
                  <h3 className="h-3" style={{ margin: '0.35rem 0 0.4rem' }}>{s.title}</h3>
                  <p className="text-muted" style={{ margin: 0 }}>{s.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* FAQ Accordion */}
          <section style={{ maxWidth: '820px', margin: '0 auto 2rem' }}>
            <span className="eyebrow">FAQ</span>
            <h2 className="h-2" style={{ margin: '0.35rem 0 1.5rem' }}>Common questions</h2>
            <div style={{ display: 'grid', gap: '0.75rem' }}>
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="card" style={{ overflow: 'hidden' }}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      style={{
                        width: '100%',
                        padding: '1.125rem 1.25rem',
                        background: 'none',
                        border: 'none',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '1rem',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontWeight: 500,
                        fontSize: '0.95rem',
                        color: 'var(--color-text-primary)',
                      }}
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        size={18}
                        style={{
                          transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 200ms ease',
                          flexShrink: 0,
                        }}
                      />
                    </button>
                    {isOpen && (
                      <div style={{ padding: '0 1.25rem 1.125rem', color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div style={{ marginTop: '1.5rem' }}>
              <Link to="/explore" className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                Browse destinations
              </Link>
            </div>
          </section>
        </div>

        <NextPageBanner
          eyebrow="Next in the Journey"
          title="About RAAHI"
          description="Learn why we built a calm, structured trip planner and how the itinerary engine works."
          to="/about"
          ctaLabel="Read About Us"
        />
      </main>

      <PublicFooter />
    </div>
  );
};

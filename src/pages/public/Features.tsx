import React, { Suspense, lazy, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  FolderKanban,
  IndianRupee,
  MapPin,
  ShieldCheck,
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
    title: 'Day-wise itinerary',
    description:
      'Generate a structured plan with morning, afternoon, and evening slots tailored to your selected destination, days, and interests.',
    cta: 'Try it',
    to: '/register',
    meta: 'Morning · Afternoon · Evening',
  },
  {
    icon: IndianRupee,
    title: 'Cost estimate',
    description:
      'Review an instant INR cost breakdown across stay, food, local transport, travel mode, and entry fees before locking your plan.',
    cta: 'Try it',
    to: '/register',
    meta: 'Stay · Food · Transport · Entry',
  },
  {
    icon: MapPin,
    title: 'Nearby places',
    description:
      'Search attractions, food, hotels, hospitals, ATMs, and fuel around your current location or any Indian city sorted by real distance.',
    cta: 'Explore places',
    to: '/explore',
    meta: 'Real distance sorting',
  },
  {
    icon: FolderKanban,
    title: 'Saved trips',
    description:
      'Keep all your upcoming, draft, and completed trips in one dashboard—edit places, regenerate schedules, or delete trips anytime.',
    cta: 'Try it',
    to: '/register',
    meta: 'Edit · Regenerate · Delete',
  },
  {
    icon: ShieldCheck,
    title: 'Secure 2FA login',
    description:
      'Protect your account with Google Authenticator 6-digit verification codes and single-use backup codes.',
    cta: 'Get started',
    to: '/register',
    meta: 'TOTP 2FA + Backup Codes',
  },
];

const FAQS = [
  {
    q: 'How is the cost calculated?',
    a: 'From stay, food, transport and entry fees. It is an estimate, not a booking price.',
  },
  {
    q: 'How do I log in?',
    a: 'With your username, password and a Google Authenticator code.',
  },
  {
    q: 'What if I lose my phone?',
    a: 'Use one of your backup codes.',
  },
  {
    q: 'Can I change my plan?',
    a: 'Yes, you can edit, regenerate or delete it.',
  },
];

export const Features: React.FC = () => {
  const { user } = useAuth();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <PublicNavbar />

      <div aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', opacity: 0.45 }}>
        <Suspense fallback={null}>
          <OneDayWorld />
        </Suspense>
      </div>

      <main style={{ flex: 1, paddingTop: '6.5rem', paddingBottom: '2rem', position: 'relative', zIndex: 2 }}>
        <div className="container">
          <div style={{ maxWidth: '680px', marginBottom: '3.25rem' }}>
            <span className="eyebrow">Features</span>
            <h1 className="h-1" style={{ margin: '0.4rem 0 0.875rem' }}>
              Everything your trip needs.
            </h1>
            <p className="text-lead" style={{ margin: 0 }}>
              Built for clear day-wise planning, transparent cost estimates, and reliable account security.
            </p>
          </div>

          <div style={{ display: 'grid', gap: '2.5rem', marginBottom: '4rem' }}>
            {FEATURE_SECTIONS.map((feat, idx) => {
              const Icon = feat.icon;
              const isReversed = idx % 2 === 1;
              const targetTo = feat.to === '/register' && user ? '/trips/new' : feat.to;

              return (
                <div key={feat.title} className="grid-2" style={{ gap: '2rem', alignItems: 'center' }}>
                  <div style={{ order: isReversed ? 2 : 1 }}>
                    <h2 className="h-2" style={{ margin: '0 0 0.65rem' }}>{feat.title}</h2>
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
                        padding: '1.85rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '1.25rem',
                      }}
                    >
                      <div
                        style={{
                          width: '52px',
                          height: '52px',
                          borderRadius: 'var(--radius-lg)',
                          backgroundColor: 'var(--color-accent-tint)',
                          color: 'var(--color-accent)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Icon size={24} />
                      </div>
                      <div>
                        <div className="h-3" style={{ marginBottom: '0.25rem' }}>{feat.title}</div>
                        <div className="text-mono" style={{ color: 'var(--color-accent)', fontSize: '0.8rem' }}>
                          {feat.meta}
                        </div>
                      </div>
                    </TiltCard>
                  </div>
                </div>
              );
            })}
          </div>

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
          </section>
        </div>

        <NextPageBanner
          eyebrow="Next Page"
          title="Making trip planning simple"
          description="Read about the problem we solve, our approach, and what we value."
          to="/about"
          ctaLabel="Go to About Us"
        />
      </main>

      <PublicFooter />
    </div>
  );
};

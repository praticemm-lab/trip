import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
import { CartographyBackdrop } from '@/components/3d/CartographyBackdrop';
import { TiltCard } from '@/components/animations/TiltCard';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { useAuth } from '@/features/auth/AuthContext';

const FEATURE_SECTIONS = [
  {
    id: 'itinerary',
    icon: Sparkles,
    title: 'Day-wise itinerary',
    description:
      'Generate a structured plan with morning, afternoon, and evening slots tailored to your selected destination, days, and interests.',
    cta: 'Try it',
    to: '/register',
    meta: 'Morning · Afternoon · Evening',
    preview: (
      <div style={{ display: 'grid', gap: '0.5rem', width: '100%' }}>
        {[
          { slot: '09:30 AM', stop: 'City Palace', cat: 'Heritage' },
          { slot: '01:30 PM', stop: 'Jantar Mantar', cat: 'Museum' },
          { slot: '05:00 PM', stop: 'Hawa Mahal', cat: 'Landmark' },
        ].map((item) => (
          <div key={item.stop} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.55rem 0.75rem', borderRadius: '8px', backgroundColor: 'var(--color-bg)', border: '1px solid var(--color-border)', fontSize: '0.82rem' }}>
            <span className="text-mono" style={{ color: 'var(--color-accent)', fontSize: '0.74rem' }}>{item.slot}</span>
            <span style={{ fontWeight: 500 }}>{item.stop}</span>
            <span className="badge badge-accent">{item.cat}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 'cost',
    icon: IndianRupee,
    title: 'Cost estimate',
    description:
      'Review an instant INR cost breakdown across stay, food, local transport, travel mode, and entry fees before locking your plan.',
    cta: 'Try it',
    to: '/register',
    meta: 'Stay · Food · Transport · Entry',
    preview: (
      <div style={{ display: 'grid', gap: '0.45rem', width: '100%', fontSize: '0.82rem' }}>
        {[
          { label: 'Stay & Meals (3 days)', val: '₹11,300' },
          { label: 'Road Fuel (Car · 15 km/L)', val: '₹2,640' },
          { label: 'Sightseeing Entry Fees', val: '₹1,200' },
        ].map((row) => (
          <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0.75rem', borderRadius: '8px', backgroundColor: 'var(--color-bg)', border: '1px solid var(--color-border)' }}>
            <span className="text-muted">{row.label}</span>
            <span className="text-mono" style={{ fontWeight: 600 }}>{row.val}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 'nearby',
    icon: MapPin,
    title: 'Nearby places',
    description:
      'Search attractions, food, hotels, hospitals, ATMs, and fuel around your current location or any Indian city sorted by real distance.',
    cta: 'Explore places',
    to: '/explore',
    meta: 'Real distance sorting',
    preview: (
      <div style={{ display: 'grid', gap: '0.45rem', width: '100%', fontSize: '0.82rem' }}>
        {[
          { name: 'Lalbagh Botanical Garden', dist: '1.8 km' },
          { name: 'Indian Coffee House', dist: '2.4 km' },
          { name: 'HP Fuel & EV Station', dist: '3.1 km' },
        ].map((poi) => (
          <div key={poi.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.45rem 0.75rem', borderRadius: '8px', backgroundColor: 'var(--color-bg)', border: '1px solid var(--color-border)' }}>
            <span style={{ fontWeight: 500 }}>{poi.name}</span>
            <span className="badge badge-amber text-mono">{poi.dist}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 'saved',
    icon: FolderKanban,
    title: 'Saved trips',
    description:
      'Keep all your upcoming, draft, and completed trips in one dashboard—edit places, regenerate schedules, or delete trips anytime.',
    cta: 'Try it',
    to: '/register',
    meta: 'Edit · Regenerate · Delete',
    preview: (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', width: '100%' }}>
        <span className="badge badge-accent text-mono">Jaipur · 3 Days · Upcoming</span>
        <span className="badge badge-amber text-mono">Goa · 4 Days · Draft</span>
        <span className="badge text-mono">Hampi · 2 Days · Completed</span>
      </div>
    ),
  },
  {
    id: 'security',
    icon: ShieldCheck,
    title: 'Secure 2FA login',
    description:
      'Protect your account with Google Authenticator 6-digit verification codes and single-use backup codes.',
    cta: 'Get started',
    to: '/register',
    meta: 'TOTP 2FA + Backup Codes',
    preview: (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', width: '100%', padding: '0.65rem 0.85rem', borderRadius: '10px', backgroundColor: 'var(--color-bg)', border: '1px solid var(--color-border)' }}>
        <div>
          <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>Google Authenticator TOTP</div>
          <div className="text-muted" style={{ fontSize: '0.76rem' }}>Fernet-encrypted secret · 8 recovery codes</div>
        </div>
        <span className="badge badge-success text-mono">6-DIGIT OTP</span>
      </div>
    ),
  },
];

const FAQS = [
  {
    q: 'How is the cost calculated?',
    a: 'From stay, food, transport and entry fees. It is an estimate, not a booking price.',
  },
  {
    q: 'How do I log in?',
    a: 'With your email, password and a Google Authenticator code.',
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
      <CartographyBackdrop />

      <main style={{ flex: 1, paddingTop: '6.75rem', paddingBottom: '2rem', position: 'relative', zIndex: 2 }}>
        <div className="container">
          <div style={{ maxWidth: '680px', marginBottom: '3.25rem' }}>
            <span className="badge badge-amber text-mono" style={{ marginBottom: '0.5rem' }}>Platform Capabilities</span>
            <h1 className="h-1" style={{ margin: '0.25rem 0 0.875rem' }}>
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
                <motion.div
                  key={feat.id}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: idx * 0.04 }}
                  className="grid-2"
                  style={{ gap: '2rem', alignItems: 'center' }}
                >
                  <div style={{ order: isReversed ? 2 : 1 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.5rem' }}>
                      <span className="badge badge-accent text-mono">{feat.meta}</span>
                    </div>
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
                        padding: '1.5rem',
                        display: 'grid',
                        gap: '1rem',
                        boxShadow: 'var(--shadow-sm)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '10px',
                            backgroundColor: 'var(--color-accent-tint)',
                            color: 'var(--color-accent)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Icon size={20} />
                        </div>
                        <div className="h-3" style={{ margin: 0 }}>{feat.title}</div>
                      </div>
                      {feat.preview}
                    </TiltCard>
                  </div>
                </motion.div>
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
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          style={{ overflow: 'hidden' }}
                        >
                          <div style={{ padding: '0 1.25rem 1.125rem', color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>
                            {item.a}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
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

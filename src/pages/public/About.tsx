import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { PublicNavbar } from '@/components/navigation/PublicNavbar';
import { PublicFooter } from '@/components/navigation/PublicFooter';
import { NextPageBanner } from '@/components/navigation/NextPageBanner';
import { CartographyBackdrop } from '@/components/3d/CartographyBackdrop';
import { TiltCard } from '@/components/animations/TiltCard';
import { MagneticButton } from '@/components/animations/MagneticButton';

const ROAD_STEPS = [
  {
    step: '01',
    title: 'Choose where and when',
    text: 'Start with your origin city, destination, dates, and travel style.',
  },
  {
    step: '02',
    title: 'Match interests with real places',
    text: 'Places in your destination are grouped into morning, afternoon, and evening slots.',
  },
  {
    step: '03',
    title: 'Review your cost breakdown',
    text: 'Stay, food, local transport, travel fare, and entry fees are calculated clearly.',
  },
  {
    step: '04',
    title: 'Adjust and save',
    text: 'Reorder, replace, or regenerate stops and keep your itinerary saved in your account.',
  },
];

export const About: React.FC = () => {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <PublicNavbar />
      <CartographyBackdrop />

      <main style={{ flex: 1, paddingTop: '6.75rem', paddingBottom: '2rem', position: 'relative', zIndex: 2 }}>
        <div className="container" style={{ maxWidth: '960px' }}>
          <div style={{ marginBottom: '2.75rem' }}>
            <span className="badge badge-amber text-mono" style={{ marginBottom: '0.5rem' }}>About RAAHI</span>
            <h1 className="h-1" style={{ margin: '0.25rem 0 0.85rem' }}>
              Making Indian trip planning calm and structured.
            </h1>
            <p className="text-lead" style={{ margin: 0 }}>
              Built as an academic travel-tech project (BCS586, APS College of Engineering, Bengaluru) to turn scattered travel notes into practical day-by-day itineraries.
            </p>
          </div>

          <div className="grid-2" style={{ marginBottom: '1.75rem' }}>
            <TiltCard className="card" style={{ padding: '1.75rem' }}>
              <span className="eyebrow">The problem</span>
              <h2 className="h-3" style={{ margin: '0.45rem 0 0.65rem' }}>
                Planning takes time across many websites
              </h2>
              <p className="text-muted" style={{ margin: 0 }}>
                Travellers juggle attraction lists, distance checks, and rough cost notes across
                multiple tabs before they even have a usable daily schedule.
              </p>
            </TiltCard>

            <TiltCard className="card" style={{ padding: '1.75rem' }}>
              <span className="eyebrow">Our solution</span>
              <h2 className="h-3" style={{ margin: '0.45rem 0 0.65rem' }}>
                One place for a day-wise plan
              </h2>
              <p className="text-muted" style={{ margin: 0 }}>
                RAAHI brings origin-to-destination routing, day-by-day scheduling, OCR screenshot extraction, and INR cost estimation together in one planner.
              </p>
            </TiltCard>
          </div>

          <div className="grid-2" style={{ marginBottom: '2.75rem' }}>
            <div className="card" style={{ padding: '1.75rem' }}>
              <span className="eyebrow">How it works</span>
              <h2 className="h-3" style={{ margin: '0.45rem 0 0.65rem' }}>
                Your choices are matched with real places and costs
              </h2>
              <p className="text-muted" style={{ margin: 0 }}>
                Your chosen destination, duration, group size, travel mode, and interests are matched
                with real geocoded places and transparent cost rates to produce an editable itinerary.
              </p>
            </div>

            <div className="card" style={{ padding: '1.75rem' }}>
              <span className="eyebrow">What we value</span>
              <h2 className="h-3" style={{ margin: '0.45rem 0 0.65rem' }}>
                Clarity, honesty, privacy
              </h2>
              <p className="text-muted" style={{ margin: 0 }}>
                Clear schedules without clutter, honest disclosure when live transit APIs are unavailable, and strong Google Authenticator 2FA protection for every user account.
              </p>
            </div>
          </div>

          {/* Vertical Road Timeline */}
          <section className="card" style={{ padding: '2.25rem', marginBottom: '2rem', boxShadow: 'var(--shadow-sm)' }}>
            <span className="eyebrow">Planning Road</span>
            <h2 className="h-2" style={{ margin: '0.35rem 0 1.5rem' }}>From trip details to departure</h2>

            <div style={{ display: 'grid', gap: '1rem', borderLeft: '2px solid var(--color-accent-tint)', paddingLeft: '1.25rem' }}>
              {ROAD_STEPS.map((m, idx) => (
                <motion.div
                  key={m.step}
                  initial={{ opacity: 0, x: -14 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.4, delay: idx * 0.08 }}
                  style={{
                    display: 'flex',
                    gap: '1rem',
                    alignItems: 'flex-start',
                    padding: '1rem',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--color-bg)',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <span
                    className="text-mono"
                    style={{
                      padding: '0.22rem 0.6rem',
                      borderRadius: '9999px',
                      backgroundColor: 'var(--color-accent)',
                      color: '#FFFFFF',
                      fontSize: '0.75rem',
                      flexShrink: 0,
                    }}
                  >
                    {m.step}
                  </span>
                  <div style={{ flex: 1 }}>
                    <h3 className="h-3" style={{ margin: '0 0 0.25rem' }}>{m.title}</h3>
                    <p className="text-muted" style={{ margin: 0 }}>{m.text}</p>
                  </div>
                  <CheckCircle2 size={18} style={{ color: 'var(--color-accent)', flexShrink: 0 }} />
                </motion.div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.75rem', flexWrap: 'wrap' }}>
              <MagneticButton to="/features" className="btn btn-primary btn-sm" style={{ borderRadius: '9999px' }}>
                <span>Features</span>
                <ArrowRight size={15} />
              </MagneticButton>
              <MagneticButton to="/contact" className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                <span>Contact</span>
              </MagneticButton>
            </div>
          </section>
        </div>

        <NextPageBanner
          eyebrow="Next Page"
          title="Have a question?"
          description="Send us a message directly using the contact form."
          to="/contact"
          ctaLabel="Go to Contact"
        />
      </main>

      <PublicFooter />
    </div>
  );
};

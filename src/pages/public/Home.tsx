import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  IndianRupee,
  Layers,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PublicNavbar } from '@/components/navigation/PublicNavbar';
import { PublicFooter } from '@/components/navigation/PublicFooter';
import { NextPageBanner } from '@/components/navigation/NextPageBanner';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { TiltCard } from '@/components/animations/TiltCard';
import { useAuth } from '@/features/auth/AuthContext';
import { EXPLORE_PLACES } from '@/utils/destinations';
import { formatInr } from '@/utils/format';

const OneDayWorld = lazy(() => import('@/components/3d/OneDayWorld'));

gsap.registerPlugin(ScrollTrigger);

const SAMPLE_JAIPUR_DAYS = [
  {
    day: 'Day 1',
    title: 'Walled City Landmarks',
    budget: 5200,
    places: ['City Palace', 'Jantar Mantar', 'Hawa Mahal'],
  },
  {
    day: 'Day 2',
    title: 'Forts & Lake Views',
    budget: 5600,
    places: ['Amber Fort', 'Jal Mahal', 'Nahargarh Fort'],
  },
  {
    day: 'Day 3',
    title: 'Museums & Bazaars',
    budget: 4200,
    places: ['Albert Hall Museum', 'Birla Mandir', 'Johari Bazaar'],
  },
];

export const Home: React.FC = () => {
  const { user } = useAuth();
  const rootRef = useRef<HTMLDivElement>(null);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false
  );

  const startPlanningTarget = user ? '/trips/new' : '/register';

  useEffect(() => {
    if (reducedMotion) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.rise-section').forEach((el) => {
        gsap.fromTo(
          el,
          { y: 24, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.7,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 82%', once: true },
          }
        );
      });

      gsap.fromTo(
        '.sample-day-card',
        { y: 24, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.7,
          stagger: 0.14,
          ease: 'power2.out',
          scrollTrigger: { trigger: '#section-sample-plan', start: 'top 76%', once: true },
        }
      );
    }, rootRef);

    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [reducedMotion]);

  return (
    <div ref={rootRef} style={{ position: 'relative' }}>
      <PublicNavbar />

      {/* Shared Light 3D Background — never blocks clicks or scrolling */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
        }}
      >
        <Suspense fallback={<div style={{ width: '100%', height: '100%', background: '#FAF9F6' }} />}>
          <OneDayWorld reducedMotion={reducedMotion} />
        </Suspense>
      </div>

      <main style={{ position: 'relative', zIndex: 2 }}>
        {/* 1. HERO */}
        <section
          id="section-hero"
          style={{
            minHeight: '88vh',
            display: 'flex',
            alignItems: 'center',
            paddingTop: '96px',
            paddingBottom: '4rem',
          }}
        >
          <div className="container">
            <div
              className="card"
              style={{
                maxWidth: '620px',
                padding: '2.5rem',
                backgroundColor: 'rgba(255, 255, 255, 0.88)',
                backdropFilter: 'blur(10px)',
                boxShadow: 'var(--shadow-lg)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.875rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span className="eyebrow">RAAHI · Smart Trip Planner</span>
                <button
                  type="button"
                  onClick={() => setReducedMotion((v) => !v)}
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem' }}
                >
                  {reducedMotion ? 'Enable motion' : 'Reduce motion'}
                </button>
              </div>

              <h1 className="h-display" style={{ margin: '0 0 1rem' }}>
                Your whole trip, planned day by day.
              </h1>

              <p className="text-lead" style={{ margin: '0 0 2rem' }}>
                Choose a destination and your days. Get a clear plan with an estimated cost.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.875rem' }}>
                <MagneticButton to={startPlanningTarget} className="btn btn-pill-glow">
                  <span>Start Planning</span>
                  <ArrowRight size={17} />
                </MagneticButton>
                <MagneticButton to="/explore" className="btn btn-secondary" style={{ borderRadius: '9999px' }}>
                  Explore Places
                </MagneticButton>
              </div>
            </div>
          </div>
        </section>

        {/* 2. WHY USE IT */}
        <section
          id="section-why"
          className="rise-section"
          style={{
            padding: '5rem 0',
            backgroundColor: 'rgba(250, 249, 246, 0.94)',
            borderTop: '1px solid var(--color-border)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.5rem' }}>
              <div>
                <span className="eyebrow">Why Use It</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0' }}>Simple structure for every trip</h2>
              </div>
              <Link to="/features" className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                View Features <ArrowRight size={15} />
              </Link>
            </div>

            <div className="grid-3">
              {[
                {
                  icon: Clock,
                  title: 'Saves time',
                  desc: 'Stop piecing together notes and browser tabs—organise your destination and days in one place.',
                },
                {
                  icon: Layers,
                  title: 'Clear day-wise plan',
                  desc: 'Get a structured morning, afternoon, and evening schedule that you can reorder anytime.',
                },
                {
                  icon: IndianRupee,
                  title: 'Know the estimated cost',
                  desc: 'See a transparent INR cost breakdown for stay, food, transport, and entry fees before you go.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <TiltCard key={item.title} className="card" style={{ padding: '1.75rem' }}>
                    <div
                      style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: 'var(--radius-md)',
                        backgroundColor: 'var(--color-accent-tint)',
                        color: 'var(--color-accent)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: '1rem',
                      }}
                    >
                      <Icon size={20} />
                    </div>
                    <h3 className="h-3" style={{ margin: '0 0 0.5rem' }}>{item.title}</h3>
                    <p className="text-muted" style={{ margin: 0 }}>{item.desc}</p>
                  </TiltCard>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. POPULAR DESTINATIONS (6 cards in a grid) */}
        <section
          id="section-destinations"
          className="rise-section"
          style={{
            padding: '5rem 0',
            backgroundColor: 'rgba(240, 238, 234, 0.94)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.5rem' }}>
              <div>
                <span className="eyebrow">Popular Destinations</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0' }}>Explore six Indian favourites</h2>
              </div>
              <Link to="/explore" className="btn btn-primary btn-sm" style={{ borderRadius: '9999px' }}>
                Explore all <ArrowRight size={15} />
              </Link>
            </div>

            <div className="grid-3">
              {EXPLORE_PLACES.map((place) => (
                <Link
                  key={place.id}
                  to={`/explore?place=${encodeURIComponent(place.name)}`}
                  style={{ textDecoration: 'none' }}
                >
                  <TiltCard className="card" style={{ overflow: 'hidden', height: '100%' }}>
                    <div style={{ position: 'relative', height: '190px', backgroundColor: 'var(--color-bg-secondary)' }}>
                      <img
                        src={place.imageUrl}
                        alt={`${place.name}, ${place.state}`}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        loading="lazy"
                      />
                      <span
                        className="badge badge-accent"
                        style={{ position: 'absolute', top: '0.75rem', left: '0.75rem', backgroundColor: '#FFFFFF' }}
                      >
                        {place.type}
                      </span>
                    </div>
                    <div style={{ padding: '1.125rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                        <h3 className="h-3" style={{ margin: 0 }}>{place.name}</h3>
                        <span className="text-mono" style={{ color: 'var(--color-accent)', fontSize: '0.78rem' }}>
                          {place.suggestedDays} days
                        </span>
                      </div>
                      <p className="text-muted" style={{ margin: '0.35rem 0 0.5rem', fontSize: '0.8125rem' }}>
                        {place.highlights.join(' · ')}
                      </p>
                      <div className="text-mono" style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                        {place.state} · {place.goodTime}
                      </div>
                    </div>
                  </TiltCard>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 4. SAMPLE PLAN (Jaipur, labelled "Sample") */}
        <section
          id="section-sample-plan"
          className="rise-section"
          style={{
            padding: '5rem 0',
            backgroundColor: 'rgba(250, 249, 246, 0.95)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
              <div>
                <span className="badge badge-accent" style={{ marginBottom: '0.5rem' }}>Sample</span>
                <h2 className="h-1" style={{ margin: '0 0 0.4rem' }}>3 days in Jaipur</h2>
                <p className="text-muted" style={{ margin: 0 }}>
                  An example of how your day-wise itinerary and estimated cost are organised.
                </p>
              </div>
              <MagneticButton to={startPlanningTarget} className="btn btn-primary btn-sm" style={{ borderRadius: '9999px' }}>
                Plan your own trip <ArrowRight size={15} />
              </MagneticButton>
            </div>

            <div className="grid-3">
              {SAMPLE_JAIPUR_DAYS.map((d) => (
                <div key={d.day} className="card sample-day-card" style={{ padding: '1.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <span className="badge badge-accent text-mono">{d.day} · Sample</span>
                    <span className="text-mono" style={{ fontSize: '0.78rem', color: 'var(--color-accent)' }}>
                      {formatInr(d.budget)}
                    </span>
                  </div>
                  <h3 className="h-3" style={{ margin: '0 0 0.875rem' }}>{d.title}</h3>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
                    {d.places.map((p, idx) => (
                      <li
                        key={p}
                        style={{
                          padding: '0.5rem 0.75rem',
                          borderRadius: 'var(--radius-sm)',
                          backgroundColor: 'var(--color-bg)',
                          border: '1px solid var(--color-border)',
                          fontSize: '0.875rem',
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>{p}</span>
                        <span className="text-mono" style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                          Stop {idx + 1}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. HOW IT WORKS */}
        <section
          id="section-how"
          className="rise-section"
          style={{
            padding: '5rem 0',
            backgroundColor: 'rgba(240, 238, 234, 0.94)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ marginBottom: '2.5rem' }}>
              <span className="eyebrow">How It Works</span>
              <h2 className="h-1" style={{ margin: '0.4rem 0 0' }}>Seven steps from start to itinerary</h2>
            </div>

            <div className="grid-3">
              {[
                { step: '1', title: 'Starting location', desc: 'Type your starting Indian city or locality, or detect it with one click.' },
                { step: '2', title: 'Destination', desc: 'Pick any Indian city, hill station, town, or landmark with verified coordinates.' },
                { step: '3', title: 'Compare modes & costs', desc: 'Review Car, Bike, Bus, Public transport, and Walking distances plus INR cost ranges.' },
                { step: '4', title: 'Nearby places', desc: 'Discover attractions, local food, stays, ATMs, and fuel around your destination.' },
                { step: '5', title: 'Personalised itinerary', desc: 'Generate a day-wise morning, afternoon, and evening schedule tailored to your days.' },
                { step: '6', title: 'Routes & directions', desc: 'Inspect road distances, travel times, and interactive map routes between stops.' },
                { step: '7', title: 'Manage your trip', desc: 'Add places manually or via screenshot OCR, reorder stops, and track updates anytime.' },
              ].map((s) => (
                <div key={s.step} className="card card-lift" style={{ padding: '1.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.875rem' }}>
                    <span className="badge badge-accent text-mono">{s.step}.</span>
                    <CheckCircle2 size={18} style={{ color: 'var(--color-accent)' }} />
                  </div>
                  <h3 className="h-3" style={{ margin: '0 0 0.5rem' }}>{s.title}</h3>
                  <p className="text-muted" style={{ margin: 0 }}>{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. FEATURES PREVIEW */}
        <section
          id="section-features"
          className="rise-section"
          style={{
            padding: '5rem 0',
            backgroundColor: 'rgba(250, 249, 246, 0.95)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.5rem' }}>
              <div>
                <span className="eyebrow">Features Preview</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0' }}>Everything in one place</h2>
              </div>
              <Link to="/features" className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                All features <ArrowRight size={15} />
              </Link>
            </div>

            <div className="grid-3">
              {[
                { icon: Sparkles, title: 'Day-wise itinerary', desc: 'Organised daily slots with places matched to your interests and proximity.' },
                { icon: MapPin, title: 'Nearby places', desc: 'Find attractions, restaurants, hotels, ATMs, hospitals, and fuel near any location.' },
                { icon: ShieldCheck, title: 'Secure 2FA login', desc: 'Accounts are protected with Google Authenticator verification and backup codes.' },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <Link key={feat.title} to="/features" style={{ textDecoration: 'none' }}>
                    <TiltCard className="card" style={{ padding: '1.75rem', height: '100%' }}>
                      <div
                        style={{
                          width: '42px',
                          height: '42px',
                          borderRadius: 'var(--radius-md)',
                          backgroundColor: 'var(--color-accent-tint)',
                          color: 'var(--color-accent)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginBottom: '1rem',
                        }}
                      >
                        <Icon size={20} />
                      </div>
                      <h3 className="h-3" style={{ margin: '0 0 0.5rem' }}>{feat.title}</h3>
                      <p className="text-muted" style={{ margin: 0 }}>{feat.desc}</p>
                    </TiltCard>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. FINAL CALL */}
        <section
          id="section-final-cta"
          className="rise-section"
          style={{
            padding: '5rem 0 2rem',
            backgroundColor: 'rgba(240, 238, 234, 0.95)',
          }}
        >
          <div className="container">
            <div
              className="card"
              style={{
                padding: '3.25rem 2.5rem',
                textAlign: 'center',
                maxWidth: '720px',
                margin: '0 auto',
                boxShadow: 'var(--shadow-md)',
              }}
            >
              <span className="eyebrow">Ready to Begin</span>
              <h2 className="h-1" style={{ margin: '0.4rem 0 1rem' }}>Where to next?</h2>
              <p className="text-lead" style={{ maxWidth: '500px', margin: '0 auto 2rem' }}>
                Create your account and build your next day-wise itinerary with an estimated INR budget.
              </p>
              <MagneticButton to={startPlanningTarget} className="btn btn-pill-glow">
                <span>Start Planning</span>
                <Calendar size={18} />
              </MagneticButton>
            </div>
          </div>
        </section>

        <NextPageBanner
          eyebrow="Next Page"
          title="Explore Indian destinations"
          description="Filter mountains, nature, heritage, and beaches and inspect trip highlights."
          to="/explore"
          ctaLabel="Go to Explore"
        />
      </main>

      <PublicFooter />
    </div>
  );
};

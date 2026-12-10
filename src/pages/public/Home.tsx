import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Calendar,
  Camera,
  Clock,
  Compass,
  IndianRupee,
  KeyRound,
  Layers,
  Lock,
  MapPin,
  Route,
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

const ScenicJourneyWorld = lazy(() => import('@/components/3d/ScenicJourneyWorld'));

gsap.registerPlugin(ScrollTrigger);

const SCENIC_CHAPTERS = [
  { id: 'himalayas', tag: '01 · Mountains', label: 'Manali & Himalayan Foothills', detail: 'Road elevation & fuel telemetry' },
  { id: 'heritage', tag: '02 · Heritage', label: 'Jaipur & Sandstone Circuits', detail: 'Morning · Afternoon · Evening slots' },
  { id: 'coastal', tag: '03 · Coast', label: 'Goa & Kerala Backwaters', detail: 'Nearby essentials & route maps' },
];

const SAMPLE_JAIPUR_DAYS = [
  {
    day: 'Day 1',
    title: 'Walled City Landmarks',
    budget: 5200,
    slots: [
      { time: 'Morning', place: 'City Palace' },
      { time: 'Afternoon', place: 'Jantar Mantar' },
      { time: 'Evening', place: 'Hawa Mahal' },
    ],
  },
  {
    day: 'Day 2',
    title: 'Forts & Lake Views',
    budget: 5600,
    slots: [
      { time: 'Morning', place: 'Amber Fort' },
      { time: 'Afternoon', place: 'Jal Mahal' },
      { time: 'Evening', place: 'Nahargarh Fort' },
    ],
  },
  {
    day: 'Day 3',
    title: 'Museums & Bazaars',
    budget: 4200,
    slots: [
      { time: 'Morning', place: 'Albert Hall Museum' },
      { time: 'Afternoon', place: 'Birla Mandir' },
      { time: 'Evening', place: 'Johari Bazaar' },
    ],
  },
];

const WORKFLOW_STEPS = [
  { step: '01', title: 'Starting location', desc: 'Search any Indian city or detect your GPS origin.' },
  { step: '02', title: 'Destination', desc: 'Pick cities, towns, or landmarks with real coordinates.' },
  { step: '03', title: 'Compare modes', desc: 'Review Car, Bike, Bus, Public transport & Walking.' },
  { step: '04', title: 'Nearby places', desc: 'Discover attractions, food, ATMs, stays & fuel.' },
  { step: '05', title: 'Day-wise plan', desc: 'Generate morning, afternoon & evening schedules.' },
  { step: '06', title: 'Routes & maps', desc: 'Inspect road distances & interactive route lines.' },
  { step: '07', title: 'Manage trip', desc: 'Add via screenshot OCR, reorder stops & save.' },
];

export const Home: React.FC = () => {
  const { user } = useAuth();
  const rootRef = useRef<HTMLDivElement>(null);
  const [activeSampleDay, setActiveSampleDay] = useState<number>(0);
  const [activeChapter, setActiveChapter] = useState<number>(0);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false
  );

  const startPlanningTarget = user ? '/trips/new' : '/register';

  useEffect(() => {
    if (reducedMotion) return;

    const lenis = new Lenis({
      duration: 1.0,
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
          { y: 22, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 84%', once: true },
          }
        );
      });

      gsap.fromTo(
        '.workflow-node',
        { y: 16, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.5,
          stagger: 0.07,
          ease: 'power2.out',
          scrollTrigger: { trigger: '#section-how', start: 'top 80%', once: true },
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
    <div ref={rootRef} style={{ position: 'relative', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <PublicNavbar />

      {/* Full-Viewport Cinematic 3D Scenic Highway World — Scroll-driven & Non-blocking */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
        }}
      >
        <Suspense fallback={<div style={{ width: '100%', height: '100%', background: 'linear-gradient(180deg, #DCEAE8 0%, #FAF9F6 60%, #FAF3E4 100%)' }} />}>
          <ScenicJourneyWorld reducedMotion={reducedMotion} activeChapter={activeChapter} />
        </Suspense>
      </div>

      <main style={{ position: 'relative', zIndex: 2 }}>
        {/* HERO — Integrated Foreground Composition over Live 3D Indian Highway */}
        <section
          id="section-hero"
          style={{
            minHeight: '92vh',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            paddingTop: '108px',
            paddingBottom: '2.5rem',
          }}
        >
          <div className="container" style={{ marginTop: 'auto', marginBottom: 'auto' }}>
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              style={{
                maxWidth: '640px',
                padding: '2.25rem',
                borderRadius: '20px',
                backgroundColor: 'rgba(255, 255, 255, 0.86)',
                backdropFilter: 'blur(10px)',
                border: '1px solid rgba(231, 229, 224, 0.9)',
                boxShadow: 'var(--shadow-lg)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                <span className="badge badge-amber text-mono">
                  <Compass size={13} /> RAAHI · India Smart Travel Planner
                </span>
                <button
                  type="button"
                  onClick={() => setReducedMotion((v) => !v)}
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '0.75rem', padding: '0.2rem 0.65rem', borderRadius: '9999px' }}
                >
                  {reducedMotion ? 'Enable motion' : 'Reduce motion'}
                </button>
              </div>

              <h1 className="h-display" style={{ margin: '0 0 1rem' }}>
                Turn every Indian highway into a structured journey.
              </h1>

              <p className="text-lead" style={{ margin: '0 0 1.75rem' }}>
                Plan from your starting city to your destination with real road routing, mode comparison, screenshot OCR extraction, and an editable day-wise INR itinerary.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.875rem' }}>
                <MagneticButton to={startPlanningTarget} className="btn btn-pill-glow">
                  <span>Start Planning</span>
                  <ArrowRight size={17} />
                </MagneticButton>
                <MagneticButton to="/explore" className="btn btn-secondary" style={{ borderRadius: '9999px', padding: '0.82rem 1.5rem' }}>
                  Explore Destinations
                </MagneticButton>
              </div>
            </motion.div>
          </div>

          {/* Connected Scenic Corridor Telemetry Strip */}
          <div className="container" style={{ marginTop: '2rem' }}>
            <div className="grid-3" style={{ gap: '0.85rem' }}>
              {SCENIC_CHAPTERS.map((ch, idx) => {
                const active = activeChapter === idx;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setActiveChapter(idx)}
                    className="card"
                    style={{
                      textAlign: 'left',
                      padding: '0.95rem 1.15rem',
                      cursor: 'pointer',
                      backgroundColor: active ? 'rgba(255, 255, 255, 0.95)' : 'rgba(250, 249, 246, 0.82)',
                      backdropFilter: 'blur(8px)',
                      borderColor: active ? 'var(--color-amber)' : 'var(--color-border)',
                      boxShadow: active ? 'var(--shadow-md)' : 'var(--shadow-xs)',
                      transition: 'transform 200ms ease, border-color 200ms ease',
                    }}
                  >
                    <div className="eyebrow" style={{ fontSize: '0.68rem', color: active ? 'var(--color-amber)' : 'var(--color-accent)' }}>
                      {ch.tag}
                    </div>
                    <div style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--color-text-primary)', marginTop: '0.15rem' }}>
                      {ch.label}
                    </div>
                    <div className="text-muted" style={{ fontSize: '0.78rem', marginTop: '0.15rem' }}>{ch.detail}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 1. WHY CHOOSE RAAHI */}
        <section
          id="section-why"
          className="rise-section"
          style={{
            padding: '4.75rem 0',
            backgroundColor: 'rgba(255, 255, 255, 0.94)',
            borderTop: '1px solid var(--color-border)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.25rem' }}>
              <div>
                <span className="eyebrow">1 · Why Choose RAAHI</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0' }}>Built for calm, realistic trip planning</h2>
              </div>
              <Link to="/about" className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                Our approach <ArrowRight size={15} />
              </Link>
            </div>

            <div className="grid-3">
              {[
                {
                  icon: Clock,
                  title: 'Saves planning hours',
                  desc: 'Replace scattered notes and browser tabs with one structured workspace from origin to daily stops.',
                },
                {
                  icon: Layers,
                  title: 'Balanced day-wise slots',
                  desc: 'Morning, afternoon, and evening schedules clustered by proximity so you spend less time backtracking.',
                },
                {
                  icon: IndianRupee,
                  title: 'Honest INR cost breakdown',
                  desc: 'Transparent estimates for stay, food, entry fees, and road fuel — never inventing fake bus or train fares.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <TiltCard key={item.title} className="card" style={{ padding: '1.75rem' }}>
                    <div
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '12px',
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

        {/* 2. POPULAR INDIAN DESTINATIONS */}
        <section
          id="section-destinations"
          className="rise-section"
          style={{
            padding: '4.75rem 0',
            backgroundColor: 'rgba(240, 238, 234, 0.94)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.25rem' }}>
              <div>
                <span className="eyebrow">2 · Popular Indian Destinations</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0' }}>Six curated Indian circuits</h2>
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
                  <TiltCard className="card" style={{ overflow: 'hidden', height: '100%', display: 'flex', flexDirection: 'column' }}>
                    <div
                      style={{
                        position: 'relative',
                        height: '205px',
                        background: 'var(--gradient-teal)',
                      }}
                    >
                      {!brokenImages[place.id] ? (
                        <img
                          src={place.imageUrl}
                          alt={`${place.name}, ${place.state}`}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          loading="lazy"
                          onError={() => setBrokenImages((prev) => ({ ...prev, [place.id]: true }))}
                        />
                      ) : (
                        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FAF9F6', fontFamily: 'var(--font-heading)', fontSize: '1.35rem' }}>
                          {place.name}
                        </div>
                      )}
                      <span
                        className="badge"
                        style={{ position: 'absolute', top: '0.85rem', left: '0.85rem', backgroundColor: 'rgba(255,255,255,0.94)', color: 'var(--color-deep-teal)' }}
                      >
                        {place.type}
                      </span>
                      <span
                        className="badge badge-amber text-mono"
                        style={{ position: 'absolute', bottom: '0.85rem', right: '0.85rem' }}
                      >
                        {formatInr(place.estimatedBudgetInr)}
                      </span>
                    </div>
                    <div style={{ padding: '1.25rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                        <h3 className="h-3" style={{ margin: 0 }}>{place.name}</h3>
                        <span className="text-mono" style={{ color: 'var(--color-accent)', fontSize: '0.78rem' }}>
                          {place.suggestedDays} days
                        </span>
                      </div>
                      <p className="text-muted" style={{ margin: 0, fontSize: '0.84rem', flex: 1 }}>
                        {place.highlights.join(' · ')}
                      </p>
                      <div className="text-mono" style={{ fontSize: '0.74rem', color: 'var(--color-text-secondary)' }}>
                        {place.state} · {place.goodTime}
                      </div>
                    </div>
                  </TiltCard>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 3. SAMPLE ITINERARY PREVIEW */}
        <section
          id="section-sample-plan"
          className="rise-section"
          style={{
            padding: '4.75rem 0',
            backgroundColor: 'rgba(250, 249, 246, 0.96)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
              <div>
                <span className="badge badge-amber" style={{ marginBottom: '0.5rem' }}>Sample Itinerary</span>
                <h2 className="h-1" style={{ margin: '0 0 0.4rem' }}>3 days in Jaipur</h2>
                <p className="text-muted" style={{ margin: 0 }}>
                  Inspect how RAAHI organises morning, afternoon, and evening stops with an estimated daily cost.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {SAMPLE_JAIPUR_DAYS.map((d, idx) => (
                  <button
                    key={d.day}
                    type="button"
                    onClick={() => setActiveSampleDay(idx)}
                    className={`btn btn-sm ${activeSampleDay === idx ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ borderRadius: '9999px' }}
                  >
                    {d.day}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid-3">
              {SAMPLE_JAIPUR_DAYS.map((d, idx) => {
                const isFocused = activeSampleDay === idx;
                return (
                  <motion.div
                    key={d.day}
                    whileHover={reducedMotion ? undefined : { y: -3 }}
                    className="card"
                    onClick={() => setActiveSampleDay(idx)}
                    style={{
                      padding: '1.5rem',
                      cursor: 'pointer',
                      borderColor: isFocused ? 'var(--color-accent)' : 'var(--color-border)',
                      boxShadow: isFocused ? 'var(--shadow-md)' : 'var(--shadow-xs)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                      <span className={`badge text-mono ${isFocused ? 'badge-amber' : 'badge-accent'}`}>
                        {d.day} · Sample
                      </span>
                      <span className="text-mono" style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--color-accent)' }}>
                        {formatInr(d.budget)}
                      </span>
                    </div>
                    <h3 className="h-3" style={{ margin: '0 0 0.875rem' }}>{d.title}</h3>
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
                      {d.slots.map((slot) => (
                        <li
                          key={slot.place}
                          style={{
                            padding: '0.55rem 0.75rem',
                            borderRadius: 'var(--radius-sm)',
                            backgroundColor: 'var(--color-bg)',
                            border: '1px solid var(--color-border)',
                            fontSize: '0.86rem',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span style={{ fontWeight: 500 }}>{slot.place}</span>
                          <span className="text-mono" style={{ fontSize: '0.72rem', color: 'var(--color-text-secondary)' }}>
                            {slot.time}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. HOW RAAHI WORKS — Connected 7-Step Route Timeline */}
        <section
          id="section-how"
          className="rise-section"
          style={{
            padding: '4.75rem 0',
            backgroundColor: 'rgba(232, 240, 239, 0.88)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.25rem' }}>
              <div>
                <span className="eyebrow">4 · How RAAHI Works</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0' }}>Seven connected steps from route to itinerary</h2>
              </div>
              <MagneticButton to={startPlanningTarget} className="btn btn-primary btn-sm" style={{ borderRadius: '9999px' }}>
                <span>Start Step 1</span>
                <ArrowRight size={15} />
              </MagneticButton>
            </div>

            <div
              className="card"
              style={{
                padding: '1.75rem',
                backgroundColor: '#FFFFFF',
                display: 'grid',
                gap: '0.75rem',
              }}
            >
              {WORKFLOW_STEPS.map((s, idx) => (
                <div
                  key={s.step}
                  className="workflow-node"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1rem',
                    padding: '0.85rem 1rem',
                    borderRadius: '10px',
                    backgroundColor: idx % 2 === 0 ? 'var(--color-bg)' : 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <span
                    className="text-mono"
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '9999px',
                      backgroundColor: idx === 6 ? 'var(--color-amber)' : 'var(--color-accent)',
                      color: '#FFFFFF',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {s.step}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--color-text-primary)' }}>
                      {s.title}
                    </div>
                    <div className="text-muted" style={{ fontSize: '0.84rem' }}>{s.desc}</div>
                  </div>
                  <span className="text-mono" style={{ fontSize: '0.72rem', color: 'var(--color-text-secondary)', flexShrink: 0 }}>
                    {idx < 6 ? 'Next →' : 'Saved'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. PLATFORM FEATURES */}
        <section
          id="section-features"
          className="rise-section"
          style={{
            padding: '4.75rem 0',
            backgroundColor: 'rgba(250, 249, 246, 0.96)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.25rem' }}>
              <div>
                <span className="eyebrow">5 · Platform Features</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0' }}>Practical tools for every trip</h2>
              </div>
              <Link to="/features" className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                Explore all features <ArrowRight size={15} />
              </Link>
            </div>

            <div className="grid-2">
              {[
                {
                  icon: Sparkles,
                  tag: 'Itinerary Engine',
                  title: 'Automated Day-Wise Scheduling',
                  desc: 'Generates morning, afternoon, and evening stops with automatic reorganisation when you change trip days.',
                },
                {
                  icon: Route,
                  tag: 'OSRM & Geocoding',
                  title: 'Multi-Mode Route & Fuel Comparison',
                  desc: 'Calculates real road distance and compares Car, Bike, Bus, Public transport, and Walking cleanly.',
                },
                {
                  icon: Camera,
                  tag: 'RapidOCR + Vision',
                  title: 'Screenshot Place Extraction',
                  desc: 'Upload travel screenshots in the Trip Planner, review verified matches, and confirm them into your trip.',
                },
                {
                  icon: MapPin,
                  tag: 'Overpass + Nominatim',
                  title: 'Nearby & Along-Route Essentials',
                  desc: 'Locate attractions, food, stays, hospitals, ATMs, and fuel stations sorted by Haversine distance.',
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <Link key={feat.title} to="/features" style={{ textDecoration: 'none' }}>
                    <TiltCard className="card" style={{ padding: '1.65rem', height: '100%', display: 'flex', gap: '1.1rem', alignItems: 'flex-start' }}>
                      <div
                        style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '12px',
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
                      <div>
                        <span className="eyebrow" style={{ fontSize: '0.68rem', color: 'var(--color-amber)' }}>{feat.tag}</span>
                        <h3 className="h-3" style={{ margin: '0.2rem 0 0.45rem' }}>{feat.title}</h3>
                        <p className="text-muted" style={{ margin: 0 }}>{feat.desc}</p>
                      </div>
                    </TiltCard>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. SECURITY & TRUST */}
        <section
          id="section-trust"
          className="rise-section"
          style={{
            padding: '4.5rem 0',
            backgroundColor: 'rgba(250, 243, 228, 0.88)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div className="card" style={{ padding: '2.25rem', display: 'grid', gap: '1.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <span className="eyebrow" style={{ color: 'var(--color-amber)' }}>6 · Security &amp; Privacy</span>
                  <h2 className="h-2" style={{ margin: '0.35rem 0 0' }}>Verified account protection &amp; transparent data rules</h2>
                </div>
                <Link to="/privacy" className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                  Read Privacy Policy <ArrowRight size={15} />
                </Link>
              </div>

              <div className="grid-3">
                {[
                  {
                    icon: ShieldCheck,
                    title: 'Mandatory Google Authenticator 2FA',
                    desc: 'Every account is protected with TOTP 2FA verification, Fernet-encrypted secrets, and 8 recovery codes.',
                  },
                  {
                    icon: Lock,
                    title: 'bcrypt & 20-Minute Session Lock',
                    desc: 'Passwords use bcrypt hashing and inactive sessions expire automatically after 20 minutes.',
                  },
                  {
                    icon: KeyRound,
                    title: '18+ Verification & Consent Log',
                    desc: 'Adults-only (18+) registration with explicit Privacy Policy (v2026-12-v1) consent tracking.',
                  },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <div key={t.title} style={{ padding: '1.1rem', borderRadius: '10px', backgroundColor: 'var(--color-bg)', border: '1px solid var(--color-border)' }}>
                      <Icon size={20} style={{ color: 'var(--color-accent)', marginBottom: '0.6rem' }} />
                      <h3 className="h-3" style={{ margin: '0 0 0.35rem', fontSize: '1.05rem' }}>{t.title}</h3>
                      <p className="text-muted" style={{ margin: 0, fontSize: '0.84rem' }}>{t.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 7. FINAL CALL TO ACTION */}
        <section
          id="section-final-cta"
          className="rise-section"
          style={{
            padding: '4.5rem 0 1.5rem',
            backgroundColor: 'rgba(250, 249, 246, 0.92)',
          }}
        >
          <div className="container">
            <div
              className="card"
              style={{
                padding: '3rem 2.25rem',
                textAlign: 'center',
                maxWidth: '760px',
                margin: '0 auto',
                boxShadow: 'var(--shadow-md)',
              }}
            >
              <span className="badge badge-amber" style={{ marginBottom: '0.75rem' }}>7 · Ready to Begin</span>
              <h2 className="h-1" style={{ margin: '0 0 0.85rem' }}>Where across India next?</h2>
              <p className="text-lead" style={{ maxWidth: '520px', margin: '0 auto 1.85rem' }}>
                Create your account, compare travel modes from your starting city, and build your next day-wise itinerary.
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.875rem', flexWrap: 'wrap' }}>
                <MagneticButton to={startPlanningTarget} className="btn btn-pill-glow">
                  <span>Start Planning</span>
                  <Calendar size={18} />
                </MagneticButton>
                <MagneticButton to="/explore" className="btn btn-secondary" style={{ borderRadius: '9999px' }}>
                  Browse Destinations
                </MagneticButton>
              </div>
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

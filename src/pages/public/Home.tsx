import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Layers,
  MapPin,
  Plane,
  ScanText,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { PublicNavbar } from '@/components/navigation/PublicNavbar';
import { PublicFooter } from '@/components/navigation/PublicFooter';
import { NextPageBanner } from '@/components/navigation/NextPageBanner';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { TiltCard } from '@/components/animations/TiltCard';
import { PlaneRouteLoader } from '@/components/animations/PlaneRouteLoader';
import { SunMoonProgress } from '@/components/animations/SunMoonProgress';
import { useAuth } from '@/features/auth/AuthContext';
import { EXPLORE_PLACES } from '@/utils/destinations';
import { formatInr } from '@/utils/format';

const OneDayWorld = lazy(() => import('@/components/3d/OneDayWorld'));

gsap.registerPlugin(ScrollTrigger);

const DAWN_HEADLINE_WORDS = ['Your', 'whole', 'trip,', 'planned', 'day', 'by', 'day.'];

const SAMPLE_JAIPUR_DAYS = [
  {
    day: 'Day 1',
    title: 'Walled City Royal Core',
    budget: 5200,
    places: ['City Palace', 'Jantar Mantar', 'Hawa Mahal'],
  },
  {
    day: 'Day 2',
    title: 'Forts & Sunset Ridge',
    budget: 5600,
    places: ['Amber Fort', 'Jal Mahal', 'Nahargarh sunset'],
  },
  {
    day: 'Day 3',
    title: 'Museums & Old Bazaars',
    budget: 4200,
    places: ['Albert Hall Museum', 'Local bazaars'],
  },
];

export const Home: React.FC = () => {
  const { user } = useAuth();
  const rootRef = useRef<HTMLDivElement>(null);
  const carouselTrackRef = useRef<HTMLDivElement>(null);
  const samplePinRef = useRef<HTMLElement>(null);

  const [sceneReady, setSceneReady] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeSampleDay, setActiveSampleDay] = useState(3);
  const [activeTimelineStep, setActiveTimelineStep] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false
  );

  const startPlanningTarget = user ? '/trips/new' : '/register';

  useEffect(() => {
    if (reducedMotion) return;

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: rootRef.current,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => setScrollProgress(self.progress),
      });

      gsap.fromTo(
        '.dawn-word',
        { y: 26, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7, stagger: 0.06, ease: 'power2.out', delay: 0.2 }
      );

      gsap.fromTo(
        '.why-card',
        { y: 28, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.7,
          stagger: 0.12,
          ease: 'power2.out',
          scrollTrigger: { trigger: '#section-why', start: 'top 76%', once: true },
        }
      );

      if (carouselTrackRef.current && window.innerWidth >= 900) {
        gsap.to(carouselTrackRef.current, {
          xPercent: -28,
          ease: 'none',
          scrollTrigger: {
            trigger: '#section-destinations',
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.5,
          },
        });
      }

      if (samplePinRef.current && window.innerWidth >= 960) {
        ScrollTrigger.create({
          trigger: samplePinRef.current,
          start: 'top top+=72',
          end: '+=520',
          pin: true,
          scrub: 0.5,
          onUpdate: (self) => {
            const p = self.progress;
            setActiveSampleDay(p < 0.3 ? 1 : p < 0.65 ? 2 : 3);
            const path = samplePinRef.current?.querySelector('.sample-route-path') as SVGPathElement | null;
            if (path) {
              const len = path.getTotalLength();
              path.style.strokeDasharray = `${len}`;
              path.style.strokeDashoffset = `${len * (1 - Math.min(1, p * 1.15))}`;
            }
          },
        });
      }

      ScrollTrigger.create({
        trigger: '#section-how',
        start: 'top 72%',
        end: 'bottom 55%',
        onUpdate: (self) => {
          setActiveTimelineStep(self.progress < 0.33 ? 0 : self.progress < 0.66 ? 1 : 2);
        },
      });

      gsap.fromTo(
        '.feature-flip-card',
        { y: 30, rotateX: 12, opacity: 0 },
        {
          y: 0,
          rotateX: 0,
          opacity: 1,
          duration: 0.7,
          stagger: 0.12,
          ease: 'power2.out',
          scrollTrigger: { trigger: '#section-features', start: 'top 75%', once: true },
        }
      );

      gsap.fromTo(
        '.finale-plane',
        { x: -110, y: 20, opacity: 0.25 },
        {
          x: 0,
          y: 0,
          opacity: 1,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: '#section-final-cta',
            start: 'top 80%',
            end: 'center center',
            scrub: 0.5,
          },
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
      <PlaneRouteLoader ready={sceneReady} />
      <PublicNavbar transparentAtTop />
      <SunMoonProgress />

      {/* Shared Fixed 3D Canvas — sits behind all content */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
        }}
      >
        <Suspense fallback={<div style={{ width: '100%', height: '100%', background: '#174A49' }} />}>
          <OneDayWorld
            scrollProgress={scrollProgress}
            mode="scroll"
            reducedMotion={reducedMotion}
            onReady={() => setSceneReady(true)}
          />
        </Suspense>
      </div>

      {/* Subtle readability gradient overlay on the left for the hero */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 1,
          pointerEvents: 'none',
          background:
            scrollProgress < 0.22
              ? 'linear-gradient(90deg, rgba(16, 26, 26, 0.74) 0%, rgba(16, 26, 26, 0.42) 48%, transparent 82%)'
              : 'rgba(250, 249, 246, 0.25)',
          transition: 'background 350ms ease',
        }}
      />

      <main style={{ position: 'relative', zIndex: 2 }}>
        {/* 1. HERO */}
        <section
          id="section-hero"
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            paddingTop: '88px',
            paddingBottom: '4rem',
          }}
        >
          <div className="container">
            <div style={{ maxWidth: '580px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                <span className="eyebrow" style={{ color: '#E8F0EF' }}>
                  RAAHI · Day-Wise Planner
                </span>
                <button
                  type="button"
                  onClick={() => setReducedMotion((v) => !v)}
                  style={{
                    border: '1px solid rgba(232, 240, 239, 0.35)',
                    background: 'rgba(23, 74, 73, 0.45)',
                    color: '#E8F0EF',
                    borderRadius: '9999px',
                    padding: '0.2rem 0.65rem',
                    fontSize: '0.72rem',
                    cursor: 'pointer',
                  }}
                >
                  {reducedMotion ? 'Resume motion' : 'Reduce motion'}
                </button>
              </div>

              <h1
                className="hero-dawn-title"
                style={{
                  fontFamily: 'var(--font-heading)',
                  fontWeight: 500,
                  color: '#FFFFFF',
                  margin: '0 0 1.25rem',
                  letterSpacing: '-0.03em',
                  lineHeight: 1.06,
                  textShadow: '0 4px 24px rgba(0, 0, 0, 0.32)',
                }}
              >
                {DAWN_HEADLINE_WORDS.map((word, idx) => (
                  <span key={idx} className="dawn-word" style={{ display: 'inline-block', marginRight: '0.26em' }}>
                    {word}
                  </span>
                ))}
              </h1>

              <p
                style={{
                  fontSize: '1.0625rem',
                  lineHeight: 1.65,
                  color: 'rgba(250, 249, 246, 0.92)',
                  margin: '0 0 2.25rem',
                  maxWidth: '490px',
                }}
              >
                Tell us where and for how long. Get a clear itinerary for every day.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.875rem', alignItems: 'center', marginBottom: '2.5rem' }}>
                <MagneticButton to={startPlanningTarget} className="btn btn-pill-glow">
                  <span>Start Planning</span>
                  <ArrowRight size={18} />
                </MagneticButton>
                <MagneticButton
                  to="/explore"
                  className="btn btn-secondary"
                  style={{
                    borderRadius: '9999px',
                    backgroundColor: 'rgba(255, 255, 255, 0.14)',
                    color: '#FFFFFF',
                    borderColor: 'rgba(255, 255, 255, 0.35)',
                    backdropFilter: 'blur(8px)',
                  }}
                >
                  Explore Places
                </MagneticButton>
              </div>

              <a
                href="#section-why"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  color: 'rgba(250, 249, 246, 0.85)',
                  fontSize: '0.8125rem',
                  textDecoration: 'none',
                }}
              >
                <ChevronDown size={16} className="animate-pulse-soft" />
                <span>Scroll to explore a full day of planning</span>
              </a>
            </div>
          </div>
        </section>

        {/* 2. WHY PLAN WITH US */}
        <section
          id="section-why"
          style={{
            padding: '5.5rem 0',
            backgroundColor: 'rgba(250, 249, 246, 0.92)',
            borderTop: '1px solid var(--color-border)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.75rem' }}>
              <div style={{ maxWidth: '600px' }}>
                <span className="eyebrow">Why Plan With Us</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0.75rem' }}>
                  Less tab-switching, clearer days
                </h2>
                <p className="text-lead" style={{ margin: 0 }}>
                  Move directly from saved ideas to an editable day-wise schedule.
                </p>
              </div>
              <Link to="/features" className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                See all features <ArrowRight size={15} />
              </Link>
            </div>

            <div className="grid-3">
              {[
                {
                  icon: Clock,
                  title: 'Saves planning time',
                  desc: 'Stop sorting screenshots and browser tabs by hand—collect places in one trip workspace.',
                },
                {
                  icon: Layers,
                  title: 'Organised day by day',
                  desc: 'Confirmed stops are grouped into balanced days with clear time slots and map routes.',
                },
                {
                  icon: SlidersHorizontal,
                  title: 'Fits your trip details',
                  desc: 'Set your exact dates, duration, INR budget, and travel preferences—and edit any stop freely.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <TiltCard key={item.title} className="card why-card" style={{ padding: '1.75rem' }}>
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

        {/* 3. POPULAR DESTINATIONS (Horizontal 3D carousel driven by vertical scroll) */}
        <section
          id="section-destinations"
          style={{
            padding: '5.5rem 0',
            backgroundColor: 'rgba(240, 238, 234, 0.94)',
            borderBottom: '1px solid var(--color-border)',
            overflow: 'hidden',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.5rem' }}>
              <div style={{ maxWidth: '620px' }}>
                <span className="eyebrow">Popular Destinations</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0.75rem' }}>
                  Six Indian places ready to plan
                </h2>
                <p className="text-lead" style={{ margin: 0 }}>
                  Click any destination to open its full highlights and suggested duration.
                </p>
              </div>
              <Link to="/explore" className="btn btn-primary btn-sm" style={{ borderRadius: '9999px' }}>
                Explore all places <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          <div
            ref={carouselTrackRef}
            style={{
              display: 'flex',
              gap: '1.5rem',
              paddingLeft: 'max(2rem, calc((100vw - 1280px) / 2 + 2rem))',
              paddingRight: '2rem',
              width: 'max-content',
            }}
          >
            {EXPLORE_PLACES.map((place) => (
              <Link
                key={place.id}
                to={`/explore?place=${encodeURIComponent(place.name)}`}
                style={{ textDecoration: 'none', width: '310px', flexShrink: 0 }}
              >
                <TiltCard className="card" style={{ overflow: 'hidden', height: '100%' }}>
                  <div style={{ position: 'relative', height: '190px' }}>
                    <img
                      src={place.imageUrl}
                      alt={place.name}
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
                    <p className="text-muted" style={{ margin: '0.35rem 0 0.65rem', fontSize: '0.8125rem' }}>
                      {place.highlights.join(' · ')}
                    </p>
                    <div className="text-mono" style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                      Best: {place.goodTime}
                    </div>
                  </div>
                </TiltCard>
              </Link>
            ))}
          </div>
        </section>

        {/* 4. SAMPLE ITINERARY (Pinned 3 days in Jaipur) */}
        <section
          ref={samplePinRef}
          id="section-sample-plan"
          style={{
            padding: '5rem 0',
            backgroundColor: 'rgba(250, 249, 246, 0.96)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
              <div style={{ maxWidth: '620px' }}>
                <span className="eyebrow">Sample Plan · 3 Days in Jaipur</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0.75rem' }}>
                  See how a trip comes together
                </h2>
                <p className="text-muted" style={{ margin: 0 }}>
                  Sample plan generated from confirmed landmarks, forts, and bazaars across Jaipur.
                </p>
              </div>
              <MagneticButton to={startPlanningTarget} className="btn btn-primary btn-sm" style={{ borderRadius: '9999px' }}>
                Create your own plan <ArrowRight size={15} />
              </MagneticButton>
            </div>

            <div className="card" style={{ padding: '1.125rem', marginBottom: '1.5rem', backgroundColor: 'var(--color-bg)' }}>
              <svg viewBox="0 0 900 80" width="100%" height="68" aria-hidden="true">
                <path d="M 45 55 C 220 10, 340 70, 450 38 C 580 5, 720 65, 855 30" fill="none" stroke="#E7E5E0" strokeWidth="3" />
                <path
                  className="sample-route-path"
                  d="M 45 55 C 220 10, 340 70, 450 38 C 580 5, 720 65, 855 30"
                  fill="none"
                  stroke="#1F5C5B"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <circle cx="45" cy="55" r="6" fill="#1F5C5B" />
                <circle cx="450" cy="38" r="6" fill="#9A6B1F" />
                <circle cx="855" cy="30" r="6" fill="#3D7A57" />
              </svg>
            </div>

            <div className="grid-3">
              {SAMPLE_JAIPUR_DAYS.map((d, idx) => {
                const active = idx < activeSampleDay;
                return (
                  <div
                    key={d.day}
                    className="card"
                    style={{
                      padding: '1.5rem',
                      opacity: active ? 1 : 0.28,
                      transform: active ? 'translateY(0)' : 'translateY(14px)',
                      transition: 'opacity 360ms ease, transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                      <span className="badge badge-accent text-mono">{d.day} · Sample plan</span>
                      <span className="text-mono" style={{ fontSize: '0.78rem', color: 'var(--color-accent)' }}>
                        {formatInr(d.budget)}
                      </span>
                    </div>
                    <h3 className="h-3" style={{ margin: '0 0 0.875rem' }}>{d.title}</h3>
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
                      {d.places.map((p, pIdx) => (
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
                            Stop {pIdx + 1}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. HOW IT WORKS */}
        <section
          id="section-how"
          style={{
            padding: '5.5rem 0',
            backgroundColor: 'rgba(240, 238, 234, 0.94)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.75rem' }}>
              <div style={{ maxWidth: '600px' }}>
                <span className="eyebrow">How It Works</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0.75rem' }}>
                  Three steps from idea to itinerary
                </h2>
              </div>
              <Link to="/features" className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                Explore workflow <ArrowRight size={15} />
              </Link>
            </div>

            <div className="grid-3">
              {[
                { step: '01', title: 'Choose destination', desc: 'Pick an Indian city and set your start and end dates.' },
                { step: '02', title: 'Add days and preferences', desc: 'Add places manually, from Nearby Places, or via screenshot OCR.' },
                { step: '03', title: 'Get your day-wise plan', desc: 'Generate a day-wise schedule, reorder stops, and view routes on OpenStreetMap.' },
              ].map((item, idx) => {
                const lit = idx <= activeTimelineStep;
                return (
                  <div
                    key={item.step}
                    className="card"
                    style={{
                      padding: '1.75rem',
                      borderColor: lit ? 'var(--color-accent)' : 'var(--color-border)',
                      boxShadow: lit ? '0 10px 24px rgba(31, 92, 91, 0.1)' : 'var(--shadow-xs)',
                      transition: 'all 300ms ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.875rem' }}>
                      <span
                        className="text-mono"
                        style={{
                          padding: '0.25rem 0.65rem',
                          borderRadius: '9999px',
                          backgroundColor: lit ? 'var(--color-accent)' : 'var(--color-bg-secondary)',
                          color: lit ? '#FFFFFF' : 'var(--color-text-secondary)',
                        }}
                      >
                        Step {item.step}
                      </span>
                      <CheckCircle2 size={18} style={{ color: lit ? 'var(--color-accent)' : 'var(--color-border-strong)' }} />
                    </div>
                    <h3 className="h-3" style={{ margin: '0 0 0.5rem' }}>{item.title}</h3>
                    <p className="text-muted" style={{ margin: 0 }}>{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. FEATURE PREVIEW */}
        <section
          id="section-features"
          style={{
            padding: '5.5rem 0',
            backgroundColor: 'rgba(250, 249, 246, 0.96)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '2.75rem' }}>
              <div style={{ maxWidth: '600px' }}>
                <span className="eyebrow">Feature Preview</span>
                <h2 className="h-1" style={{ margin: '0.4rem 0 0.75rem' }}>
                  Built around real planning tools
                </h2>
              </div>
              <Link to="/features" className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                All features <ArrowRight size={15} />
              </Link>
            </div>

            <div className="grid-3">
              {[
                {
                  icon: Sparkles,
                  title: 'AI day-wise itinerary',
                  desc: 'Organises your confirmed places into logical daily routes using Gemini AI and proximity ordering.',
                },
                {
                  icon: ScanText,
                  title: 'Screenshot OCR capture',
                  desc: 'Extract place names from travel screenshots with RapidOCR and verify them before adding.',
                },
                {
                  icon: MapPin,
                  title: 'Live OpenStreetMap view',
                  desc: 'Inspect numbered markers, colour-coded day routes, and genuinely nearby places.',
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <TiltCard
                    key={feat.title}
                    className="card feature-flip-card"
                    style={{
                      padding: '1.75rem',
                      backgroundColor: 'rgba(255, 255, 255, 0.88)',
                      backdropFilter: 'blur(8px)',
                    }}
                  >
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
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. FINAL CALL */}
        <section
          id="section-final-cta"
          style={{
            padding: '5.5rem 0 2rem',
            backgroundColor: 'rgba(240, 238, 234, 0.96)',
          }}
        >
          <div className="container">
            <div
              className="card"
              style={{
                padding: '3.5rem 2.5rem',
                textAlign: 'center',
                maxWidth: '760px',
                margin: '0 auto',
                boxShadow: 'var(--shadow-lg)',
              }}
            >
              <span className="eyebrow">Ready for Departure</span>
              <h2 className="h-1" style={{ margin: '0.4rem 0 1rem' }}>Where to next?</h2>
              <p className="text-lead" style={{ maxWidth: '520px', margin: '0 auto 2rem' }}>
                Create your account and build a clear, editable day-wise itinerary for your next
                Indian destination.
              </p>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <span className="finale-plane" aria-hidden="true" style={{ color: 'var(--color-accent)', display: 'inline-flex' }}>
                  <Plane size={26} />
                </span>
                <MagneticButton to={startPlanningTarget} className="btn btn-pill-glow">
                  <span>Start Planning</span>
                  <Calendar size={18} />
                </MagneticButton>
              </div>
            </div>
          </div>
        </section>

        <NextPageBanner
          eyebrow="Next in the Journey"
          title="Explore Indian destinations"
          description="Search mountains, beaches, heritage cities, and nature escapes with highlights and best travel seasons."
          to="/explore"
          ctaLabel="Go to Explore"
        />
      </main>

      <PublicFooter />
    </div>
  );
};

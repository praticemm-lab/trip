import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ShieldCheck, MapPin, Camera, Server, Lock, Trash2, Mail, FileText, type LucideIcon } from 'lucide-react';
import { PublicNavbar } from '@/components/navigation/PublicNavbar';
import { PublicFooter } from '@/components/navigation/PublicFooter';
import { CartographyBackdrop } from '@/components/3d/CartographyBackdrop';

export const PRIVACY_POLICY_VERSION = '2026-12-v1';

interface PolicySection {
  id: string;
  title: string;
  icon: LucideIcon;
  paragraphs: string[];
  bullets?: string[];
}

const SECTIONS: PolicySection[] = [
  {
    id: 'collect',
    title: 'A. Information We Collect',
    icon: FileText,
    paragraphs: [
      'RAAHI collects only the information needed to run your travel planning account, generate itineraries, and keep your account secure.',
    ],
    bullets: [
      'Account registration details: your full name, email address, and country eligibility code (IN).',
      'Age verification record: your date of birth, used to confirm that account holders are at least 18 years old.',
      'Policy consent record: the Privacy Policy version you accepted and the UTC timestamp of your acceptance.',
      'Authentication and security data: bcrypt-hashed passwords, encrypted Google Authenticator (TOTP) secrets, hashed recovery codes, and active session timestamps used for automatic 20-minute inactivity sign-out.',
      'Trip details and preferences: trip titles, starting locations, destinations, travel dates, traveller counts, travel mode, optional vehicle mileage and fuel price inputs, and saved travel preferences.',
      'Location coordinates: starting and destination coordinates saved with your trips, plus browser GPS coordinates when you explicitly click "Use my current location".',
      'Uploaded images and OCR output: screenshots or landmark photos you upload in the Trip Planner, along with extracted place names and raw OCR text lines.',
      'Contact form submissions: name, email, subject, and message if you submit the Contact page form.',
    ],
  },
  {
    id: 'use',
    title: 'B. How We Use Information',
    icon: ShieldCheck,
    paragraphs: [
      'We use your information strictly to provide RAAHI features and protect your account:',
    ],
    bullets: [
      'Creating and authenticating your account, enforcing the 18+ age requirement, and running TOTP two-factor verification.',
      'Generating and updating your day-wise itinerary, scheduling slots, and estimated INR trip cost breakdowns.',
      'Calculating road distances, travel durations, and route waypoints between your starting point, destination, and itinerary stops.',
      'Discovering nearby attractions, restaurants, hotels, ATMs, hospitals, and fuel stations around a chosen location.',
      'Extracting candidate place names from travel screenshots or landmark photos so you can review and add them to your trip.',
      'Receiving and responding to messages submitted through the Contact page.',
    ],
  },
  {
    id: 'location',
    title: 'C. Location Privacy',
    icon: MapPin,
    paragraphs: [
      'Location features are designed to give accurate Indian city, town, and landmark coordinates rather than rough guesses.',
    ],
    bullets: [
      'Why permission is requested: browser geolocation is requested only when you choose "Use my current location" to pre-fill your starting point or discover nearby places.',
      'How current location is used: your latitude and longitude are sent to our backend to reverse-geocode your city/area name or query nearby places.',
      'Manual locations and trip storage: manually entered starting locations, destinations, and their geocoded coordinates are stored in the RAAHI database as part of your saved trip.',
      'Denying or revoking permission: you can deny browser location permission at any time in your browser settings and type any Indian starting city or landmark manually instead.',
      'External mapping requests: when searching locations, calculating routes, or discovering nearby places, coordinates or search terms are queried against external OpenStreetMap services (Nominatim, Overpass, and OSRM).',
    ],
  },
  {
    id: 'ocr',
    title: 'D. Uploaded Images and OCR',
    icon: Camera,
    paragraphs: [
      'When you upload a PNG, JPG, or WEBP image in the Trip Planner:',
    ],
    bullets: [
      'Local OCR first: images are read in memory using RapidOCR (PaddleOCR ONNX) to detect readable place names without storing the raw image file permanently on disk.',
      'Optional AI Vision fallback: if no readable text is detected in a photo and a Google Gemini API key is configured on the server, the image may be sent to the Gemini Vision API to identify visible landmarks.',
      'Review before saving: extracted candidate places are displayed to you for confirmation. Only places you explicitly confirm (or manually add) are saved to your trip in the database.',
    ],
  },
  {
    id: 'third-party',
    title: 'E. Third-Party Services',
    icon: Server,
    paragraphs: [
      'RAAHI integrates only the following external providers and libraries actually configured in the application:',
    ],
    bullets: [
      'Google Maps Platform (Maps JavaScript API, Places API (New), Routes API, Geocoding API): interactive maps, place search, nearby essential services, and route calculation when enabled. Usage of Google Maps features is subject to the Google Maps/Google Earth Additional Terms of Service (https://maps.google.com/help/terms_maps/) and Google Privacy Policy (https://policies.google.com/privacy).',
      'OpenStreetMap Nominatim, Photon, Overpass & OSRM: fallback place search, reverse geocoding, nearby places of interest, and open road routing.',
      'Leaflet & OpenStreetMap Tiles: fallback interactive route maps when Google Maps Platform is unavailable.',
      'Google Maps external links: optional outbound links when you choose to open directions in Google Maps.',
      'Google Authenticator (TOTP standard): time-based 6-digit two-factor authentication codes.',
      'Google Gemini API (optional Vision OCR): text extraction and landmark recognition from uploaded Trip Planner images.',
    ],
  },
  {
    id: 'security',
    title: 'F. Data Security',
    icon: Lock,
    paragraphs: [
      'We apply practical security controls across authentication and trip storage:',
    ],
    bullets: [
      'Passwords are hashed using bcrypt and are never stored in plain text.',
      'Two-factor TOTP secrets are encrypted at rest using Fernet symmetric encryption, and recovery codes are stored as SHA-256 hashes.',
      'Authenticated sessions use signed JWT bearer tokens backed by server-side session records that automatically expire after 20 minutes of inactivity or upon logout.',
      'All trip, place, and itinerary endpoints verify user ownership so another account cannot access or edit your trips.',
    ],
  },
  {
    id: 'retention',
    title: 'G. Data Retention and Account Deletion',
    icon: Trash2,
    paragraphs: [
      'Your account profile, consent record, trips, confirmed places, and itineraries remain stored in the RAAHI database while your account is active.',
      'You can remove individual places or delete entire trips directly inside the application at any time. Full automated self-service account deletion is not currently implemented in Settings; to request deletion of your account and associated records, please submit a request through the Contact page.',
    ],
  },
  {
    id: 'rights',
    title: 'H. User Rights and Contact',
    icon: Mail,
    paragraphs: [
      'You may request access to your stored account data, correction of inaccurate profile details, or deletion of your account by reaching out through RAAHI’s Contact page.',
      'No standalone support email address is configured for RAAHI at this time; all privacy and account requests submitted via the Contact page are recorded directly in the application database for review.',
    ],
  },
];

export const PrivacyPolicy: React.FC = () => {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <PublicNavbar />
      <CartographyBackdrop />

      <main style={{ flex: 1, paddingTop: '6.75rem', paddingBottom: '4rem', position: 'relative', zIndex: 2 }}>
        <div className="container" style={{ maxWidth: '880px' }}>
          <div className="card" style={{ padding: '2rem', marginBottom: '1.5rem', boxShadow: 'var(--shadow-md)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.65rem' }}>
              <span className="eyebrow">Privacy Policy</span>
              <span className="badge badge-amber text-mono">Version {PRIVACY_POLICY_VERSION}</span>
            </div>
            <h1 className="h-1" style={{ margin: '0 0 0.75rem' }}>How RAAHI handles your data</h1>
            <p className="text-lead" style={{ margin: '0 0 1.25rem' }}>
              This policy explains in plain English what information RAAHI collects, how location and uploaded screenshots work, and how your account is protected.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {SECTIONS.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  className="badge"
                  style={{ textDecoration: 'none', border: '1px solid var(--color-border)' }}
                >
                  {s.title.split('.')[0]}
                </a>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gap: '1.125rem' }}>
            {SECTIONS.map((section) => {
              const Icon = section.icon;
              return (
                <motion.section
                  key={section.id}
                  id={section.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35 }}
                  className="card"
                  style={{ padding: '1.5rem' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.75rem' }}>
                    <div
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: 'var(--color-accent-tint)',
                        color: 'var(--color-accent)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Icon size={18} />
                    </div>
                    <h2 className="h-3" style={{ margin: 0 }}>{section.title}</h2>
                  </div>

                  {section.paragraphs.map((p, i) => (
                    <p key={i} className="text-muted" style={{ margin: '0 0 0.65rem', lineHeight: 1.65 }}>
                      {p}
                    </p>
                  ))}

                  {section.bullets && (
                    <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '0.45rem', color: 'var(--color-text-secondary)', fontSize: '0.92rem', lineHeight: 1.55 }}>
                      {section.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                </motion.section>
              );
            })}
          </div>

          <div className="card" style={{ padding: '1.5rem', marginTop: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Questions or data deletion requests?</div>
              <div className="text-muted" style={{ fontSize: '0.85rem' }}>
                Reach out via our Contact page or return to account registration.
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <Link to="/contact" className="btn btn-secondary btn-sm">
                Open Contact Page
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Back to Registration
              </Link>
            </div>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};

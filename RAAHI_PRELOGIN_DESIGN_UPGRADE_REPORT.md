# RAAHI – Second Pre-Login Design Upgrade Report

> **Visual Direction:** Cinematic 3D Travel Experience (No Globe)  
> **Scope:** Pre-login public pages (`/`, `/explore`, `/features`, `/about`, `/contact`, `/privacy`) and public auth shell (`/login`, `/register`, `/verify-otp`).  
> **Strict Isolation:** Authenticated dashboard pages (`src/pages/dashboard/*`), `src/components/navigation/AppNavbar.tsx`, and `backend/` remain untouched.

---

## 1. How the Globe Concept Was Removed

- Deleted `src/components/3d/IndiaGlobeHero.tsx` (`Test-Path` verified `False`).
- Replaced all globe/sphere/Earth hero concepts with a scroll-driven **Cinematic 3D Scenic Highway & Indian Landscape World** (`src/components/3d/ScenicJourneyWorld.tsx`).

---

## 2. New 3D Scenes & Animations Implemented

### A. `src/components/3d/ScenicJourneyWorld.tsx` (Landing Page `/`)
- **Winding Indian Highway (`CatmullRomCurve3` + `TubeGeometry` + `@react-three/drei` `Line`):** Tarmac road ribbon with dashed warm-amber (`#C68B3C`) centreline curving across three landscape zones.
- **Layered Indian Landscapes:** Snow-capped Himalayan peaks (`#143E3D` / `#1F5C5B` / `#FAF9F6`), warm sandstone hills (`#C68B3C`), and a coastal water horizon (`#DCEAE8`).
- **Animated Vehicles & Beacons:** Stylized teal/amber cruiser car (`CruiserVehicle`) driving smoothly along the road curve, high-altitude regional plane (`HighAltitudePlane`), and floating `@react-three/drei` `Float` milestone beacons.
- **Scroll & Chapter Camera Choreography (`CameraChoreography`):** Smoothly glides the camera along the scenic highway as the user scrolls OR clicks any of the 3 Scenic Corridor chapters (`01 · Mountains`, `02 · Heritage`, `03 · Coast`) in `Home.tsx`.
- **Resilience & Performance:** Lazy-loaded (`dist/assets/ScenicJourneyWorld-09OVg4PH.js`, `7.82 kB`), capped at `dpr` `[1, 1.25]` mobile / `[1, 1.65]` desktop, checks `isWebGLAvailable()` and `webglcontextlost`, provides a warm-ivory/teal gradient fallback, and halts motion when `reducedMotion` is enabled.

### B. App-Wide Motion & Page Upgrades
- **`src/app/App.tsx`:** Wrapped `<AppRouter />` in `<MotionConfig reducedMotion="user">` so all `motion/react` animations honour OS `prefers-reduced-motion`.
- **`src/pages/public/Home.tsx` (`/`):** Full-viewport `ScenicJourneyWorld` integrated behind an editorial hero card + 3-chapter Scenic Corridor strip, `Lenis` + `GSAP ScrollTrigger` section reveals, interactive 3-day Jaipur sample plan, connected 7-step route timeline (no isolated 7th card), platform features, and security/privacy trust section.
- **`src/pages/public/Explore.tsx` (`/explore`):** `motion` layout transitions on category filtering, image hover zoom (`whileHover={{ scale: 1.04 }}`) with `onError` fallback, INR budget & duration badges, and `AnimatePresence` detail modal.
- **`src/pages/public/Features.tsx` (`/features`):** `whileInView` animated feature demonstration cards (schedule slots, INR breakdown, distance-sorted POIs, saved trip badges, 2FA OTP badge) + smooth `AnimatePresence` FAQ accordion.
- **`src/pages/public/About.tsx` (`/about`):** `whileInView` animated 4-step `ROAD_STEPS` vertical timeline.
- **`src/pages/public/Contact.tsx` (`/contact`):** `motion` form entrance + animated paper-plane `Send` icon + preserved DB submission.
- **`src/pages/public/PrivacyPolicy.tsx` (`/privacy`):** `whileInView` section reveals + quick-jump section pills (`A`–`H`) + preserved `2026-12-v1` text.
- **`src/components/3d/Auth3DBackdrop.tsx` (`/login`, `/register`, `/verify-otp`):** Animated SVG route path (`strokeDashoffset`) on the left editorial panel + `key={cardKey}` `motion.div` card transition between Login, Register, and VerifyOTP.

---

## 3. Files Modified & Created

- **Removed:** `src/components/3d/IndiaGlobeHero.tsx`
- **Created:** `src/components/3d/ScenicJourneyWorld.tsx`, `RAAHI_PRELOGIN_DESIGN_UPGRADE_REPORT.md`
- **Modified:** `src/app/App.tsx`, `src/components/3d/Auth3DBackdrop.tsx`, `src/pages/public/Home.tsx`, `src/pages/public/Explore.tsx`, `src/pages/public/Features.tsx`, `src/pages/public/About.tsx`, `src/pages/public/Contact.tsx`, `src/pages/public/PrivacyPolicy.tsx`

---

## 4. Functionality Preserved

- Login, Registration (18+ DOB check, India-only rule, Privacy Policy consent checkbox & timestamp), mandatory Google Authenticator TOTP 2FA, 8 recovery codes, 20-minute inactivity timeout, `Contact` DB persistence (`POST /api/v1/contact`), `Explore` search/category filters/`?place=` deep links/pending-trip handoff, and all authenticated dashboard pages (`src/pages/dashboard/*`, `AppNavbar.tsx`).

---

## 5. Tests Executed & Actual Results

| Check | Command | Outcome | Notes |
|---|---|---|---|
| **TypeScript Check** | `npx tsc --noEmit` | **Passed** (0 errors) | After final edit (`task-1835`) |
| **ESLint** | `npm run lint` | **Passed** (0 errors, 0 warnings) | After final edit (`task-1835`) |
| **Frontend Unit Tests** | `npx vitest run` | **5/5 Passed** (`src/test/App.test.tsx`) | Explore, Register, Login, CreateTrip date validation, NearbyPlaces |
| **Production Build** | `npm run build` | **Passed** (31.83s) | Emitted lazy `ScenicJourneyWorld-09OVg4PH.js` (`7.82 kB`) |

---

## 6. Mandatory Self-Review & Refinements Made

| Category | Score | Evidence / Notes |
|---|---|---|
| Overall visual quality | 9/10 | Unified warm-ivory & deep-teal editorial system across all 9 pre-login pages |
| Creativity and originality | 9/10 | Custom 3D winding Indian highway with cruising vehicle, plane & layered terrain instead of generic globe |
| 3D design quality | 9/10 | `ScenicJourneyWorld` with `CatmullRomCurve3`, `TubeGeometry`, `@react-three/drei` `Float`/`Line`, fog & ACES tone mapping |
| Animation quality | 9/10 | `Lenis` + `GSAP ScrollTrigger` + `motion/react` (`MotionConfig reducedMotion="user"`) + CSS transitions |
| Landing page experience | 9/10 | Full-bleed 3D scenic stage integrated with hero card + 3-chapter camera sync |
| Page-to-page consistency | 9/10 | Shared `CartographyBackdrop`, `PublicNavbar`, `PublicFooter`, `NextPageBanner`, `Auth3DBackdrop` |
| Typography and layout | 9/10 | `Fraunces` + `Inter` + `JetBrains Mono`, connected 7-step timeline without orphan cards |
| Responsiveness | 8.5/10 | Verified CSS responsive grids (`hero-split-grid`, `auth-split-grid`, `mobile-menu-btn`) in code; **not visually tested in live Chrome** |
| Performance | 9/10 | Lazy-loaded `7.82 kB` 3D chunk, capped DPR, WebGL fallback, zero extra libraries |
| Functionality preservation | 10/10 | All 5 Vitest tests pass; dashboard & backend files untouched |

**Improvements Executed During Self-Review:**
1. **Interactive Hero Chapter Buttons (`Home.tsx` + `ScenicJourneyWorld.tsx`):** Initially the 3 Scenic Corridor chapter buttons only highlighted UI state without moving the 3D scene. Connected `activeChapter` to `CameraChoreography` (`chapterBiasRef`) so clicking a chapter smoothly glides the 3D camera along the highway.
2. **Global Reduced-Motion Enforcement (`App.tsx`):** Added `<MotionConfig reducedMotion="user">` around `<AppRouter />` so all `motion.*` transitions across every pre-login page automatically respect OS `prefers-reduced-motion`.

---

## 7. Remaining Issues / Browser Verification Note

- **Live Chrome DevTools Inspection & Screenshots:** Could not be executed in this environment because `chrome_devtools` MCP could not connect (`Could not find DevToolsActivePort for chrome at C:\Users\Dell\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`). Responsiveness (`8.5/10`) and visual polish should be spot-checked in Chrome once remote debugging is enabled.

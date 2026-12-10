# RAAHI – Pre-Login Redesign Report

> **Design Direction:** Editorial Horizon & Interactive Cartography  
> **Scope:** Pre-login public website (`/`, `/explore`, `/features`, `/about`, `/contact`, `/privacy`) and public authentication shell (`/login`, `/register`, `/verify-otp`).  
> **Strict Isolation Verified:** Authenticated dashboard pages (`src/pages/dashboard/*`), `src/components/navigation/AppNavbar.tsx`, and `backend/` were **not modified** (`git status --short src/pages/dashboard/ src/components/navigation/AppNavbar.tsx backend/` returned clean).

---

## 1. Redesigned Pages

| Page | Route | File | Summary of Changes |
|---|---|---|---|
| **Landing Page** | `/` | `src/pages/public/Home.tsx` | Full-width split hero with lazy-loaded 3D `IndiaGlobeHero`, interactive `INDIA_WAYPOINTS` selector pills, `Reduce motion` toggle, 7 redesigned sections (Why Choose RAAHI, 6 Popular Indian Destinations with image fallbacks, Interactive 3-Day Jaipur Sample Plan, Connected 7-Step Workflow Timeline with no orphan 7th card, Platform Features, Security & Privacy Trust strip, Final CTA). |
| **Explore** | `/explore` | `src/pages/public/Explore.tsx` | Editorial header with live result count, `CartographyBackdrop`, INR budget & suggested-days badges on destination cards, image `onError` fallback, enriched detail modal (`Modal`/AnimatePresence) displaying budget, stay, season, highlights, and `Plan this trip` handoff. |
| **Features** | `/features` | `src/pages/public/Features.tsx` | Replaced icon-only cards with visual feature preview cards (sample morning/afternoon/evening schedule, INR cost breakdown, distance-sorted nearby POIs, saved trip badges, and Google Authenticator TOTP badge) while preserving descriptions and the 4-item FAQ accordion. |
| **About Us** | `/about` | `src/pages/public/About.tsx` | Editorial storytelling layout preserving accurate BCS586 (APS College of Engineering, Bengaluru) context, Problem/Solution cards, 4-step `ROAD_STEPS` vertical timeline, and CTAs. |
| **Contact** | `/contact` | `src/pages/public/Contact.tsx` | Split layout with `CartographyBackdrop`, added Privacy & data requests link card alongside Features/Explore links, and preserved exact form validation + `POST /api/v1/contact` DB persistence (no invented email/phone/address). |
| **Privacy Policy** | `/privacy` | `src/pages/public/PrivacyPolicy.tsx` | Added quick-jump section pills (`A`–`H`) and amber version badge (`2026-12-v1`) over `CartographyBackdrop`, preserving 100% of existing disclosures and links to `/contact` & `/register`. |
| **Login / Register / VerifyOTP** | `/login`, `/register`, `/verify-otp` | `src/pages/auth/Login.tsx`, `src/pages/auth/Register.tsx`, `src/pages/auth/VerifyOTP.tsx` | Inherit the new split editorial `Auth3DBackdrop`; fixed undefined `--color-danger` fallback in `Register.tsx` to `var(--color-error)`. All fields, 18+ DOB check, Privacy Policy checkbox, inactivity timeout warning, pending-trip handoff, TOTP QR setup, and recovery codes preserved intact. |

---

## 2. Files Created & Modified

### Created
- `src/components/3d/IndiaGlobeHero.tsx` — Dedicated interactive 3D India Globe using `three`, `@react-three/fiber`, and `@react-three/drei` (`Float`, `Html`, `Line`), plotting `INDIA_WAYPOINTS` (`Manali`, `Jaipur`, `Goa`, `Hampi`, `Coorg`, `Alleppey`) with animated geodesic `QuadraticBezierCurve3` arcs, WebGL availability/context-loss fallback SVG map, and `reducedMotion` support.
- `src/components/3d/CartographyBackdrop.tsx` — Light warm-ivory SVG cartographic contour & coordinate grid backdrop for secondary public & auth pages.
- `RAAHI_PRELOGIN_REDESIGN_REPORT.md` — This implementation report.

### Modified
- `src/styles/variables.css` — Added `--color-amber: #c68b3c`, `--color-amber-soft: #faf3e4`, `--color-deep-teal: #143e3d`, and `--gradient-teal`.
- `src/styles/components.css` — Updated `.btn-pill-glow` to use `--gradient-teal` and added `.badge-amber`.
- `src/styles/global.css` — Added `.hero-split-grid`, `.auth-split-grid`, and 4-column `.footer-grid` responsive rules.
- `src/components/common/BrandMark.tsx` — Updated emblem fill to `#143E3D` with warm amber `#C68B3C` route endpoint dot (backwards-compatible with `AppNavbar.tsx`).
- `src/components/navigation/PublicNavbar.tsx` — Enabled subtitle brand lockup and refined link spacing.
- `src/components/navigation/PublicFooter.tsx` — Upgraded to 4-column editorial footer with `Explore`, `Support & Legal` (`Contact`, `Privacy Policy`), and `Account` sections.
- `src/components/navigation/NextPageBanner.tsx` — Upgraded to `--gradient-teal` banner with `#FAF3E4` CTA pill.
- `src/components/3d/Auth3DBackdrop.tsx` — Upgraded to responsive split travel-cartography panel + white form container.
- `src/pages/public/Home.tsx`, `Explore.tsx`, `Features.tsx`, `About.tsx`, `Contact.tsx`, `PrivacyPolicy.tsx`
- `src/pages/auth/Register.tsx` (`var(--color-danger, #b42318)` → `var(--color-error)`)

---

## 3. Colour & Typography Changes

- **Retained:** `#FAF9F6` (background), `#FFFFFF` (card surface), `#1C1C1E` (primary text), `#6B6B70` (secondary text), `#1F5C5B` (brand teal), `#E8F0EF` (accent tint), plus `Fraunces` (headings), `Inter` (body/UI), and `JetBrains Mono` (coordinates, distances, budgets, step numbers).
- **Selective Additions:** `#C68B3C` (warm amber beacons/badges), `#FAF3E4` (amber soft background), `#143E3D` (deep teal), and `#143E3D → #1F5C5B → #2B7B79` gradient on primary hero/banner CTAs and the auth panel.

---

## 4. 3D & Animation Implementation

- **3D Scene (`IndiaGlobeHero.tsx`):** Lazy-loaded via `React.lazy` + `Suspense` on `/` only (chunked separately by Vite into `dist/assets/IndiaGlobeHero-*.js`), capped at `dpr={[1, 1.5]}`, checks `isWebGLAvailable()` and `webglcontextlost`, and falls back to an interactive SVG map of India when WebGL is unavailable.
- **Scroll & UI Motion:** `Lenis` + `GSAP ScrollTrigger` on `Home.tsx` gated behind `reducedMotion`, `motion/react` `AnimatePresence` modal/grid transitions on `Explore.tsx`, and CSS `prefers-reduced-motion` rules in `src/styles/animations.css`.

---

## 5. Tests Executed & Actual Results

| Check | Command | Outcome | Notes |
|---|---|---|---|
| **TypeScript Check** | `npx tsc --noEmit` | **Passed** (0 errors) | Ran after final edit (`task-1782`) |
| **ESLint** | `npm run lint` | **Passed** (0 errors, 0 warnings) | Ran after final edit (`task-1782`) |
| **Frontend Unit Tests** | `npx vitest run` | **5/5 Passed** (`src/test/App.test.tsx`) | Explore, Register, Login, CreateTrip date validation, NearbyPlaces |
| **Production Build** | `npm run build` (`tsc -b && vite build`) | **Passed** (36.87s) | Emitted lazy `IndiaGlobeHero-CYMWSgiG.js` (`6.88 kB`) |
| **Dashboard/Backend Isolation** | `git status --short src/pages/dashboard/ src/components/navigation/AppNavbar.tsx backend/` | **Clean** (0 modified files) | Confirmed no unintended edits |

### Known Gaps / Not Executed
- **Live Chrome DevTools Browser Inspection & Screenshots:** Not executed in this session because `chrome_devtools` MCP could not connect (`Could not find DevToolsActivePort for chrome at C:\Users\Dell\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`). Visual inspection in a live Chrome window and screenshot capture should be done once Chrome remote debugging is enabled.

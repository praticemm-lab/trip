# RAAHI – Complete Project Discovery and Design Audit

> **Audit Mode:** Read-Only Inspection & Reporting (No code, database, configuration, or design files were modified).  
> **Scope:** Complete codebase structure, routing, shared components, colour & typography system, pre-login visual audit, 3D/animation inventory, synopsis alignment, pre-login redesign scope, and proposed premium pre-login design direction awaiting user approval.

---

## PHASE 1 – COMPLETE PROJECT STRUCTURE

### 1.1 Core Stack & Versions (Verified from `package.json` & `backend/requirements.txt`)
1. **Frontend Framework & Version:** React `^18.3.1` (`react-dom ^18.3.1`), TypeScript `~5.7.2`, Vite (`@vitejs/plugin-react ^4.3.4`, built with Vite `5.4.21`), React Router DOM `^7.1.1`.
2. **Backend Framework & Version:** FastAPI (`>=0.115.0`), Uvicorn (`>=0.32.0`), Pydantic (`>=2.10.0`), Pydantic Settings (`>=2.7.0`), SQLAlchemy (`>=2.0.36`), Python `.venv` (`3.14.3` observed in test output).
3. **Database Technology:** PostgreSQL-ready (`psycopg[binary]>=3.2.10`, default `DATABASE_URL` in `backend/app/config/settings.py`) with automatic SQLite fallback (`sqlite:///./raahi_dev.db`) in `backend/app/database/session.py` and startup schema migration `_ensure_migrations()` in `backend/app/main.py`.
4. **Authentication Implementation:**
   - Email/password login + registration with `bcrypt` (`passlib[bcrypt]`, `bcrypt>=4.0.0,<4.3.0`) password hashing (`backend/app/core/security.py`).
   - Mandatory Google Authenticator TOTP 2FA (`pyotp>=2.9.0`, `qrcode[pil]>=8.0`) with Fernet-encrypted TOTP secrets (`cryptography>=44.0.0`), 8 SHA-256 hashed single-use recovery codes (`RecoveryCode` model), replay protection (`last_totp_timestep`), and sliding-window rate limiting (`backend/app/core/rate_limit.py`).
   - JWT bearer tokens (`python-jose[cryptography]>=3.3.0`) backed by server-side `UserSession` records (`backend/app/core/deps.py`) enforcing 20-minute inactivity timeout and explicit logout revocation, plus cross-tab inactivity monitoring in `src/features/auth/AuthContext.tsx`.
   - India-only eligibility (`country_code == "IN"`), 18+ DOB age check (`_validate_adult_dob` in `backend/app/services/auth_service.py`), and Privacy Policy version/timestamp consent persistence.
5. **API Architecture:** RESTful JSON API under `/api/v1` (`backend/app/main.py`) with 7 routers (`auth`, `two_factor`, `users`, `trips`, `places`, `itinerary`, `locations`) and frontend `fetch` wrapper in `src/api/client.ts` proxied via `/api -> http://127.0.0.1:8000` in `vite.config.ts`.
6. **Routing Configuration:** Client-side `BrowserRouter` (`src/app/providers.tsx`) + `Routes` in `src/app/router.tsx`, with `ProtectedRoute` redirecting unauthenticated users to `/login` and `<Route path="*" element={<Navigate to="/" replace />} />`.
7. **Styling Architecture:** Pure CSS custom properties & modular stylesheets (`src/styles/variables.css`, `typography.css`, `animations.css`, `components.css`, `global.css`) + component-level inline `style={{ ... }}` props. **Tailwind CSS is NOT installed or used.**
8. **Animation Libraries:** `three` (`^0.170.0`), `@react-three/fiber` (`^8.17.10`), `@react-three/drei` (`^9.117.3` — installed & chunked, currently unused), `gsap` (`^3.12.5`), `lenis` (`^1.3.30`), `motion` (`^11.15.0`), and CSS `@keyframes` in `src/styles/animations.css`. **Lottie is NOT installed.**
9. **Image & Asset Directories:** `public/favicon.svg` only. No local `src/assets/` folder, no `.glb`/`.gltf` 3D models, and no local travel photos — destination photography in `src/utils/destinations.ts` references 6 external Unsplash URLs.
10. **Environment Configuration:**
    - Frontend: `.env.example` (root) and Vite proxy in `vite.config.ts`.
    - Backend: `backend/.env` and `backend/.env.example` loaded via `Settings` in `backend/app/config/settings.py` (`DATABASE_URL`, `SQLITE_FALLBACK_URL`, `SECRET_KEY`, `TOTP_ENCRYPTION_KEY`, `GEMINI_API_KEY`, `GOOGLE_MAPS_API_KEY`, `NOMINATIM_USER_AGENT`, `ENABLE_PADDLEOCR`, `CORS_ORIGINS`).
11. **Build & Deployment Configuration:** `package.json` (`npm run dev`, `tsc -b && vite build`, `eslint .`, `vitest run`), `vite.config.ts` (manual rollup chunks `three-vendor`, `map-vendor`, `motion-vendor`), `tsconfig.json`, `eslint.config.js`. No Docker, Vercel, Netlify, or CI/CD deployment manifests exist in the repository.

### 1.2 Actual Project Directory Tree
```text
c:\Users\Dell\Pictures\loop\New folder\
├── .env / .env.example / .gitignore
├── eslint.config.js
├── index.html
├── package.json / package-lock.json
├── tsconfig.json / tsconfig.tsbuildinfo
├── vite.config.ts
├── README.md / CHANGES.md / PROJECT_REPORT_BRIEF.md
├── public/
│   └── favicon.svg
├── src/
│   ├── main.tsx
│   ├── api/client.ts
│   ├── app/
│   │   ├── App.tsx
│   │   ├── providers.tsx
│   │   └── router.tsx
│   ├── components/
│   │   ├── 3d/
│   │   │   ├── Auth3DBackdrop.tsx
│   │   │   └── OneDayWorld.tsx
│   │   ├── animations/
│   │   │   ├── MagneticButton.tsx
│   │   │   ├── ScrollProgressBar.tsx
│   │   │   └── TiltCard.tsx
│   │   ├── common/
│   │   │   ├── BrandMark.tsx
│   │   │   └── StatusBanner.tsx
│   │   ├── maps/
│   │   │   └── LeafletMap.tsx
│   │   ├── modals/
│   │   │   └── Modal.tsx
│   │   └── navigation/
│   │       ├── AppNavbar.tsx
│   │       ├── NextPageBanner.tsx
│   │       ├── PublicFooter.tsx
│   │       └── PublicNavbar.tsx
│   ├── features/auth/AuthContext.tsx
│   ├── pages/
│   │   ├── auth/
│   │   │   ├── Login.tsx
│   │   │   ├── Register.tsx
│   │   │   └── VerifyOTP.tsx
│   │   ├── dashboard/
│   │   │   ├── CreateTrip.tsx
│   │   │   ├── Dashboard.tsx
│   │   │   ├── ItineraryView.tsx
│   │   │   ├── MyTrips.tsx
│   │   │   ├── NearbyPlaces.tsx
│   │   │   ├── Notifications.tsx
│   │   │   ├── Profile.tsx
│   │   │   ├── Settings.tsx
│   │   │   ├── TripDetails.tsx
│   │   │   └── TripPlanner.tsx
│   │   └── public/
│   │       ├── About.tsx
│   │       ├── Contact.tsx
│   │       ├── Explore.tsx
│   │       ├── Features.tsx
│   │       ├── Home.tsx
│   │       └── PrivacyPolicy.tsx
│   ├── services/
│   │   ├── authService.ts
│   │   └── tripService.ts
│   ├── styles/
│   │   ├── animations.css
│   │   ├── components.css
│   │   ├── global.css
│   │   ├── typography.css
│   │   └── variables.css
│   ├── test/
│   │   ├── App.test.tsx
│   │   └── setup.ts
│   ├── types/index.ts
│   └── utils/
│       ├── destinations.ts
│       ├── format.ts
│       ├── googleMaps.ts
│       └── pendingTrip.ts
└── backend/
    ├── .env / .env.example / .gitignore / README.md / requirements.txt / raahi_dev.db
    └── app/
        ├── main.py
        ├── config/settings.py
        ├── core/{deps.py, rate_limit.py, security.py}
        ├── database/session.py
        ├── models/models.py
        ├── schemas/schemas.py
        ├── routers/{auth.py, itinerary.py, locations.py, places.py, trips.py, two_factor.py, users.py}
        ├── services/{auth_service.py, itinerary_service.py, location_service.py, ocr_service.py, totp_service.py, trip_service.py}
        └── tests/{test_auth_and_2fa.py, test_trips_and_itinerary.py}
```

### 1.3 Key File Inventory & Duplicate Check
- **Duplicate implementations check:** No duplicate router, page, or service files exist. All 19 routed pages map 1:1 to distinct files in `src/pages/`.
- **Minor stale/unused artifacts observed:**
  - `README.md` mentions `ForgotPassword` under `src/pages/auth/`, which **does not exist** in `src/app/router.tsx` or `src/pages/auth/`.
  - `@react-three/drei` is declared in `package.json` and `vite.config.ts` but **not imported anywhere** in `src/`.
  - `INDIA_WAYPOINTS` in `src/utils/destinations.ts` is exported for a 3D globe but **not imported anywhere**.
  - `.hero-dawn-title` in `src/styles/typography.css` is defined but **not used anywhere**.

---

## PHASE 2 – EVERY PAGE AND ROUTE IDENTIFIED

### A. Public / Pre-Login Pages (`src/app/router.tsx`)

| Page | Exact Route | Component File | HTML Title | Main Purpose |
|---|---|---|---|---|
| Landing Page | `/` | `src/pages/public/Home.tsx` | `RAAHI — Smart Travel Planner` | Editorial hero, value props, 6 Indian destinations, Jaipur sample plan, 7-step workflow, features preview, CTA |
| Explore | `/explore` | `src/pages/public/Explore.tsx` | `RAAHI — Smart Travel Planner` | Search & category filter (`All`, `Mountains`, `Nature`, `Heritage`, `Beaches`) for 6 curated Indian destinations + detail modal |
| Features | `/features` | `src/pages/public/Features.tsx` | `RAAHI — Smart Travel Planner` | Platform feature showcase (itinerary, cost estimate, nearby places, saved trips, 2FA) + interactive FAQ accordion |
| About Us | `/about` | `src/pages/public/About.tsx` | `RAAHI — Smart Travel Planner` | Problem/solution overview, 4-step process cards, and project milestones |
| Contact | `/contact` | `src/pages/public/Contact.tsx` | `RAAHI — Smart Travel Planner` | Contact form persisted to `ContactMessage` table via `POST /api/v1/contact` |
| Privacy Policy | `/privacy` | `src/pages/public/PrivacyPolicy.tsx` | `RAAHI — Smart Travel Planner` | Versioned (`2026-12-v1`) data, location, OCR, third-party, security, retention, and rights disclosures |
| Login | `/login` | `src/pages/auth/Login.tsx` | `RAAHI — Smart Travel Planner` | Email + password login with optional `?reason=inactivity_timeout` warning and `?destination=` handoff |
| Registration | `/register` | `src/pages/auth/Register.tsx` | `RAAHI — Smart Travel Planner` | Account creation with 18+ DOB validation, India-only rule, and un-preselected Privacy Policy consent |
| 2FA Verification | `/verify-otp` | `src/pages/auth/VerifyOTP.tsx` | `RAAHI — Smart Travel Planner` | Mandatory Google Authenticator QR setup (`?mode=setup`), 8 recovery codes, and 6-digit OTP login (`?mode=login`) |

**Explicit Verification of Absent Pages:**
- **Forgot Password (`/forgot-password`):** **Does NOT exist** in `src/app/router.tsx` or `src/pages/auth/`.
- **Reset Password (`/reset-password`):** **Does NOT exist.**
- **Terms and Conditions (`/terms`):** **Does NOT exist.**

**Pre-Login Page Details (Sections, Buttons, Animations, Backgrounds, Assets, Issues):**
1. **`Home.tsx` (`/`):**
   - *Sections:* 1. Hero card (`RAAHI · Smart Trip Planner`), 2. Why Use It (`3` `TiltCard`s), 3. Popular Destinations (`6` `EXPLORE_PLACES` cards), 4. Sample Plan (`3 days in Jaipur` cards), 5. How It Works (`7` step cards), 6. Features Preview (`3` `TiltCard`s), 7. Final Call (`Where to next?`), plus `NextPageBanner` & `PublicFooter`.
   - *Buttons/Links:* `Reduce motion` toggle, `Start Planning` (`MagneticButton`), `Explore Places`, `View Features`, `Explore all`, `Plan your own trip`, `All features`, `Go to Explore`.
   - *Animations & Background:* Fullscreen fixed `OneDayWorld` (`opacity: 1`), `Lenis` smooth scroll + `GSAP ScrollTrigger` `.rise-section` fade-up & `.sample-day-card` stagger, `TiltCard`, `MagneticButton`.
   - *Assets:* 6 Unsplash destination images (`EXPLORE_PLACES`).
   - *Design Problems:* Hero uses a plain white card over low-poly cones (`OneDayWorld`) rather than an interactive 3D globe or route arc; `7` step cards in a `grid-3` leave the 7th card (`Manage your trip`) orphaned on a new row; `Home` shares the exact same `OneDayWorld` sky/peaks backdrop as every other public page.
2. **`Explore.tsx` (`/explore`):**
   - *Sections:* Header, search + category pill bar, 3-column destination card grid, animated `Modal` (`motion/react` `AnimatePresence`) with highlights, budget, suggested days, and `Plan this trip` CTA.
   - *Animations & Background:* `OneDayWorld` (`opacity: 0.45`), `TiltCard`, `motion.div` modal entrance.
   - *Design Problems:* Static 6-item local catalog (`EXPLORE_PLACES`); backdrop `OneDayWorld` is identical to `Home` and partially obscured by opaque cards.
3. **`Features.tsx` (`/features`):**
   - *Sections:* Hero header, 5 feature cards (`Day-wise itinerary`, `Cost estimate`, `Nearby places`, `Saved trips`, `Secure 2FA login`), FAQ accordion (`4` items).
   - *Design Problems:* Text-heavy cards with small Lucide icons only; no interactive visual preview or product UI screenshot/3D visual.
4. **`About.tsx` (`/about`):**
   - *Sections:* Hero header, Problem/Solution 2-col cards, How it works + milestones, `ROAD_STEPS` 4-step grid.
   - *Design Problems:* Minimal visual hierarchy; repeats the same card layout and `OneDayWorld` (`0.45`) backdrop.
5. **`Contact.tsx` (`/contact`):**
   - *Sections:* 2-col layout (left: info cards linking to `/features` & `/explore`; right: contact form with animated paper-plane `Send` icon).
   - *Design Problems:* No email/phone/office metadata (intentionally omitted because none exists in backend); form relies on `OneDayWorld` (`0.45`) background.
6. **`PrivacyPolicy.tsx` (`/privacy`):**
   - *Sections:* Header card (`Version 2026-12-v1`), 8 disclosure cards (`A`–`H`), bottom CTA card (`Open Contact Page`, `Back to Registration`).
   - *Design Problems:* Clean and readable, matches theme well; uses static `OneDayWorld` (`0.45`) backdrop.
7. **`Login.tsx` (`/login`), `Register.tsx` (`/register`), `VerifyOTP.tsx` (`/verify-otp`):**
   - *Wrapper:* Shared `Auth3DBackdrop` (`OneDayWorld` at `opacity: 0.65`, centered `24px`-radius glass card with `TiltCard maxTilt={2.5}`).
   - *Design Problems:* `Register.tsx` uses `var(--color-danger, #b42318)` (undefined variable); auth cards rely on the same low-poly `OneDayWorld` backdrop as public pages rather than a dedicated auth travel visual.

### B. Authenticated / Post-Login Pages (`ProtectedRoute` in `src/app/router.tsx`)

| Page | Route | Component File | Main Sections & Backend APIs |
|---|---|---|---|
| Dashboard | `/dashboard` | `src/pages/dashboard/Dashboard.tsx` | Welcome header, KPI stats, Your Trips, Notifications preview, Suggested Cities (`listTrips`, `listNotifications`) |
| My Trips | `/trips` | `src/pages/dashboard/MyTrips.tsx` | Filter tabs (`all`, `upcoming`, `draft`, `completed`), trip cards, edit & delete modals (`updateTrip`, `deleteTrip`) |
| Create Trip | `/trips/new` | `src/pages/dashboard/CreateTrip.tsx` | 6-step flow: Origin + GPS (`reverseGeocode`, `searchLocations`), Destination autocomplete, 5-mode comparison (`Car`, `Bike`, `Bus`, `Public transport`, `Walking` via `calculateRoute`), Dates, Duration/Travellers, Budget (`estimateBudget`, `createTrip`) |
| Trip Details | `/trips/:tripId` | `src/pages/dashboard/TripDetails.tsx` | Overview, Origin/Destination editors, Route & Fuel calculator, Along-route essential services (`findRouteServices`/`findNearbyPlaces`), Confirmed places, Schedule preview |
| Trip Planner | `/trips/:tripId/planner` | `src/pages/dashboard/TripPlanner.tsx` | OCR screenshot upload (`extractPlacesFromScreenshot`), candidate review/confirm, Manual Add Place form (`addPlace`), Confirmed Places list + category filter, `LeafletMap`, Generate Itinerary |
| Itinerary View | `/trips/:tripId/itinerary` | `src/pages/dashboard/ItineraryView.tsx` | Day tabs, reorderable/movable stop cards with transit legs, `LeafletMap` route polylines, Google Maps links, `generateItinerary`, `saveItinerary` |
| Nearby Places | `/nearby` | `src/pages/dashboard/NearbyPlaces.tsx` | GPS (`reverseGeocode`) or city search (`searchLocations`), radius/category filters (`findNearbyPlaces`), Add to Trip (`addPlace`) |
| Notifications | `/notifications` | `src/pages/dashboard/Notifications.tsx` | Notification list, Mark read / Mark all read |
| Profile | `/profile` | `src/pages/dashboard/Profile.tsx` | Edit full name (`updateProfile`), Change password (`changePassword`) |
| Settings | `/settings` | `src/pages/dashboard/Settings.tsx` | Google Authenticator 2FA enable/reset/disable (`init2faSetup`, `verify2faSetup`, `reset2fa`, `regenerateRecoveryCodes`, `disable2fa`), Sign out |

### C. Shared Components
- **Navigation:** `PublicNavbar.tsx` (public pages), `PublicFooter.tsx` (public pages), `NextPageBanner.tsx` (`/`, `/explore`, `/features`, `/about`, `/contact`), `AppNavbar.tsx` (authenticated pages).
- **Auth Shell:** `Auth3DBackdrop.tsx` (`/login`, `/register`, `/verify-otp`).
- **Common & Modals:** `BrandMark.tsx` (all navbars/footers/auth), `StatusBanner.tsx` (all forms & planners), `Modal.tsx` (`Explore.tsx`, `MyTrips.tsx`, `TripDetails.tsx`).
- **Maps & 3D & Motion:** `LeafletMap.tsx` (`TripPlanner`, `ItineraryView`, `NearbyPlaces`), `OneDayWorld.tsx` (all 6 public pages + `Auth3DBackdrop`), `MagneticButton.tsx`, `TiltCard.tsx`, `ScrollProgressBar.tsx` (inside `PublicNavbar.tsx`).

---

## PHASE 3 – COMPLETE COLOUR AND DESIGN SYSTEM AUDIT

### 3.1 Colours (Verified from `src/styles/variables.css` & `components.css`)

| Role | CSS Variable / Source | Exact HEX | RGB / RGBA | Where Used |
|---|---|---|---|---|
| **Primary Brand / Accent** | `--color-accent` | `#1F5C5B` | `rgb(31, 92, 91)` | Primary buttons, active nav links, eyebrows, badges, map/brand mark |
| **Accent Hover** | `--color-accent-hover` | `#174A49` | `rgb(23, 74, 73)` | `.btn-primary:hover`, 3D island cone |
| **Accent Tint** | `--color-accent-tint` | `#E8F0EF` | `rgb(232, 240, 239)` | Icon boxes, `.badge-accent`, `.alert-info`, focus ring, selected table rows |
| **Accent Contrast** | `--color-accent-contrast` | `#FFFFFF` | `rgb(255, 255, 255)` | Text on `.btn-primary` |
| **Main Background** | `--color-bg` | `#FAF9F6` | `rgb(250, 249, 246)` | `body`, inputs, light editorial canvas |
| **Secondary Background** | `--color-bg-secondary` | `#F0EEEA` | `rgb(240, 238, 234)` | `PublicFooter`, alternating `Home` sections, badges |
| **Tertiary Background** | `--color-bg-tertiary` | `#E7E4DE` | `rgb(231, 228, 222)` | Defined token (subtle dividers/surfaces) |
| **Card / Surface** | `--color-surface` | `#FFFFFF` | `rgb(255, 255, 255)` | `.card`, modals, dropdowns, `.btn-secondary` |
| **Primary Text** | `--color-text-primary` | `#1C1C1E` | `rgb(28, 28, 30)` | Headings, `body`, labels |
| **Secondary / Muted Text** | `--color-text-secondary` | `#6B6B70` | `rgb(107, 107, 112)` | `.text-lead`, `.text-muted`, nav links |
| **Muted Tertiary Text** | `--color-text-muted` | `#8E8E93` | `rgb(142, 142, 147)` | Subtle metadata |
| **Borders** | `--color-border` / `--color-border-strong` | `#E7E5E0` / `#D5D2CA` | `rgb(231, 229, 224)` / `rgb(213, 210, 202)` | Card borders, inputs, navbar/footer dividers |
| **Success** | `--color-success` / `--color-success-tint` | `#3D7A57` / `#EBF4EE` | `rgb(61, 122, 87)` / `rgb(235, 244, 238)` | `.alert-success`, `.badge-success` |
| **Warning** | `--color-warning` / `--color-warning-tint` | `#9A6B1F` / `#FAF3E4` | `rgb(154, 107, 31)` / `rgb(250, 243, 228)` | `.alert-warning`, `.badge-warning` |
| **Error** | `--color-error` / `--color-error-tint` | `#A4483A` / `#FAECEA` | `rgb(164, 72, 58)` / `rgb(250, 236, 234)` | `.alert-error`, `.btn-danger` |
| **Pill Glow Gradient** | `.btn-pill-glow` (`components.css`) | `#1F5C5B` → `#2B7B79` | `linear-gradient(135deg, #1f5c5b 0%, #2b7b79 100%)` | Hero, `NextPageBanner`, Auth submit buttons |
| **3D Sky Gradient** | `OneDayWorld.tsx` | `#DCEAE8` → `#FAF9F6` | `ShaderMaterial` | 3D sky dome (`uTop` to `uHorizon`) |
| **Navigation Glass** | `PublicNavbar.tsx` / `components.css` | `#FAF9F6` | `rgba(250, 249, 246, 0.72–0.94)` | Sticky public & app headers with `backdrop-filter: blur(8px–12px)` |

### 3.2 Typography (Verified from `index.html`, `variables.css`, `typography.css`)
- **Heading Font:** `'Fraunces', Georgia, serif` (`--font-heading`, weight `500`, letter-spacing `-0.02em`; `.h-display` `-0.03em`)
- **Body Font:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` (`--font-body`, weight `400`, line-height `1.6`)
- **Monospace Font:** `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace` (`--font-mono`, `tabular-nums`)
- **Sizes:** `.h-display` `clamp(2.5rem, 4.4vw, 4rem)` (`1.08` lh), `.h-1` `clamp(1.85rem, 2.8vw, 2.5rem)` (`1.18` lh), `.h-2` `clamp(1.45rem, 2vw, 1.875rem)` (`1.24` lh), `.h-3` `1.25rem` (`1.35` lh), `.eyebrow` `0.75rem` uppercase (`0.12em` tracking), `.text-lead` `1.125rem`, `.text-body` `0.9375rem`, `.text-muted` `0.875rem`, `.btn` `0.875rem` (`.btn-pill-glow` `1rem`).

### 3.3 Visual Design & Page-by-Page Consistency
- **Tokens:** Radii `4px` (`--radius-sm`), `6px` (`--radius-md`), `10px` (`--radius-lg`), `9999px` (`--radius-full`), plus `24px` hardcoded on `Auth3DBackdrop` card. Shadows use subtle warm charcoal (`rgba(28, 28, 30, 0.04–0.09)`). Container max-width `--container-max: 1280px`.
- **Inconsistencies Found:**
  1. `Register.tsx` lines 169 & 174 reference `var(--color-danger, #b42318)` instead of `var(--color-error)`.
  2. `AppNavbar.tsx` hardcodes `height: '64px'`, whereas `PublicNavbar.tsx` uses `--header-height` (`72px`).
  3. `Auth3DBackdrop.tsx` hardcodes `borderRadius: '24px'`, while `.card` defaults to `10px`.
  4. `Home.tsx` uses `.h-display` while other public pages use `.h-1`.

---

## PHASE 4 – CURRENT PRE-LOGIN WEBSITE VISUAL AUDIT

> **Honest Browser Verification Disclosure:**  
> Live Chrome DevTools visual inspection was **NOT performed** during this audit because `chrome_devtools` MCP could not connect (`Could not find DevToolsActivePort for chrome at C:\Users\Dell\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`). All Phase 4 observations below are strictly verified from the actual React/CSS source code and Vite configuration rather than pretending a live Chrome render was inspected.

- **Backgrounds across all public & auth pages:** Fixed `OneDayWorld` `<Canvas>` behind translucent cards (`#FAF9F6` / `#F0EEEA` section bands on `Home`, `opacity: 0.45` on secondary public pages, `opacity: 0.65` on auth pages).
- **Hero Layout (`Home.tsx`):** Single left-aligned translucent card (`maxWidth: 620px`) inside an `88vh` flex container, leaving the right side open for the 3D Himalayan cone island, clouds, plane, and 3 hot-air balloons.
- **Navigation (`PublicNavbar.tsx`):** Fixed frosted glass header (`72px`), desktop links (`Home`, `Explore`, `Features`, `About Us`, `Contact`), `Login`/`Dashboard` + `Start Planning` pills, and `.mobile-menu-btn` drawer below `820px` (`global.css`).
- **Responsiveness:** `.grid-2`, `.grid-3`, `.grid-4`, `.footer-grid` collapse cleanly via CSS media queries in `global.css` (`overflow-x: clip` on `html` & `body`).

---

## PHASE 5 – EXISTING ANIMATION AND 3D TECHNOLOGY AUDIT

| Technology | Installed (`package.json`) | Where Used | Status & Performance Notes |
|---|---|---|---|
| `three` (`0.170.0`) + `@react-three/fiber` (`8.17.10`) | Yes | `src/components/3d/OneDayWorld.tsx` | Functional; procedural low-poly meshes + WebGL availability fallback; dynamic DPR (`[1, 1.35]` mobile, `[1, 2]` desktop). |
| `@react-three/drei` (`9.117.3`) | Yes | **Unused anywhere** | Bundled into `three-vendor` chunk unnecessarily unless used. |
| `gsap` (`3.12.5`) | Yes | `src/app/App.tsx` (`ScrollTrigger.refresh`), `src/pages/public/Home.tsx` | Functional; drives `.rise-section` and `.sample-day-card` scroll animations. |
| `lenis` (`1.3.30`) | Yes | `src/pages/public/Home.tsx` | Functional; synced to `gsap.ticker` with `reducedMotion` guard. |
| `motion` (`11.15.0`) | Yes | `src/pages/public/Explore.tsx` | Functional; used only for `AnimatePresence` modal transitions. |
| CSS Animations | Built-in | `src/styles/animations.css`, `components.css` | Functional; `fadeSlideUp`, `pageFade`, `pulseSoft`, `spinSlow`, `.card-lift`, `prefers-reduced-motion` guard. |
| `MagneticButton` / `TiltCard` / `ScrollProgressBar` | Custom React | Public & Auth pages | Lightweight pointer-tracked CSS transforms; respect `prefers-reduced-motion`. |

**3D & Visual Assets Summary:** Zero `.glb`/`.gltf` models, zero video backgrounds, zero SVG scene illustrations (only `BrandMark` and `public/favicon.svg`), Lucide icons (`lucide-react`), Google Fonts (`Fraunces`, `Inter`, `JetBrains Mono`), and 6 external Unsplash URLs in `src/utils/destinations.ts`.

---

## PHASE 6 – WHAT RAAHI ACTUALLY DOES (SYNOPSIS VS. IMPLEMENTATION)

1. **Purpose:** RAAHI (`BCS586` mini-project, APS College of Engineering, Bengaluru) is an India-focused (`en-IN`, `Asia/Kolkata`, `INR ₹`) smart trip planner converting destinations, origin routes, screenshots, and preferences into day-wise itineraries with cost estimates and map routes.
2. **Working End-to-End Features:**
   - Auth + mandatory Google Authenticator TOTP 2FA + recovery codes + 20-min inactivity logout + 18+ DOB & Privacy Policy consent.
   - MakeMyTrip-style Create Trip (`/trips/new`) with GPS reverse geocoding, Indian autocomplete, real OSRM/Google road & walking route calculation, 5-mode comparison (`Car`, `Bike`, `Bus`, `Public transport`, `Walking`), and INR budget breakdown.
   - Trip Planner (`/trips/:tripId/planner`) with manual place entry, `RapidOCR` screenshot extraction (+ optional `Gemini Vision` fallback when API quota allows), and Leaflet map markers.
   - Itinerary Generation & Editing (`/trips/:tripId/itinerary`) with Gemini + deterministic spatial-clustering fallback, drag/move/reorder, automatic duration reorganisation, and Google Maps handoff links.
   - Nearby Places (`/nearby`) & Along-route Essential Services (`Overpass` + `Nominatim` fallback).
3. **Incomplete / Unavailable Features (Confirmed):**
   - **Forgot Password / Reset Password:** Not implemented (listed historically in `README.md` only).
   - **Live Bus / Train / Metro Fares & Schedules:** Not available (no RedBus/IRCTC/transit API connected; UI honestly discloses unavailability).
   - **AI Photo Landmark Recognition (`Gemini Vision`):** Requires active `GEMINI_API_KEY` quota (free-tier `20 req/day` limit causes `429` when exhausted).
   - **Self-Service Account Deletion:** Not implemented in `Settings.tsx` (disclosed honestly in `PrivacyPolicy.tsx`).

---

## PHASE 7 – PRE-LOGIN REDESIGN SCOPE

| Page | Actual Route | Existing Design | Existing Functionality | Redesign Required |
|---|---|---|---|---|
| Landing (`Home.tsx`) | `/` | Translucent hero card + 6 editorial sections over low-poly `OneDayWorld` | Links to `/register` or `/trips/new`, `/explore`, `/features`, `Reduce motion` toggle | **Full premium redesign** (cinematic hero, interactive 3D India globe/routes, storytelling) |
| Explore (`Explore.tsx`) | `/explore` | Filter bar + 3-col cards + modal over `OneDayWorld (0.45)` | Search, category filter, `?place=` deep link, `Plan this trip` pending-trip handoff | **High** (elevated destination showcase, keep query/pendingTrip flow) |
| Features (`Features.tsx`) | `/features` | 5 icon cards + 4 FAQ accordions over `OneDayWorld (0.45)` | Interactive FAQ accordion, CTAs to `/register` / `/explore` | **Medium-High** (visual product previews + animated feature demos) |
| About (`About.tsx`) | `/about` | 2-col editorial cards + 4 steps over `OneDayWorld (0.45)` | Informational + CTA to `/register` | **Medium** (storytelling layout, preserve copy accuracy) |
| Contact (`Contact.tsx`) | `/contact` | 2-col info + DB-backed contact form over `OneDayWorld (0.45)` | `authService.submitContact()` validation & persistence | **Light-Medium** (polish layout, keep exact form & validation) |
| Privacy Policy (`PrivacyPolicy.tsx`) | `/privacy` | Versioned card sections (`A`–`H`) | Informational + links to `/contact` & `/register` | **Minimal** (keep clean readability & exact legal text) |
| Login / Register / VerifyOTP | `/login`, `/register`, `/verify-otp` | `Auth3DBackdrop` glass card over `OneDayWorld (0.65)` | Complete auth, 18+ DOB, Privacy Policy consent, TOTP QR, recovery codes | **Visual polish only** (split or elevated backdrop; **zero auth logic changes**) |

- **Shared Components Updating:** `PublicNavbar.tsx`, `PublicFooter.tsx`, `NextPageBanner.tsx`, `OneDayWorld.tsx` (or new dedicated pre-login 3D globe scene), `Auth3DBackdrop.tsx`.
- **Shared Components / Pages Untouched (Authenticated):** `AppNavbar.tsx`, `LeafletMap.tsx`, `Dashboard.tsx`, `MyTrips.tsx`, `CreateTrip.tsx`, `TripDetails.tsx`, `TripPlanner.tsx`, `ItineraryView.tsx`, `NearbyPlaces.tsx`, `Notifications.tsx`, `Profile.tsx`, `Settings.tsx`, `AuthContext.tsx`.

---

## PHASE 8 – PROPOSED PREMIUM PRE-LOGIN DESIGN DIRECTION

1. **Current Design Summary:** Calm warm-ivory editorial theme (`#FAF9F6` / `#F0EEEA`) with deep teal (`#1F5C5B`), `Fraunces` + `Inter` + `JetBrains Mono`, and a gentle low-poly 3D mountain/plane backdrop (`OneDayWorld.tsx`). Clean and readable, but visually repetitive across every public page and lacks an international travel-tech "hero moment."
2. **Proposed Visual Direction:** **Editorial Horizon & Interactive Cartography** — keep the signature warm-ivory & deep-teal light identity (preserving seamless continuity into the authenticated dashboard) while upgrading the hero and storytelling into an atmospheric, interactive 3D India travel canvas with animated geodesic flight/road arcs, glassmorphic telemetry cards, and curated destination photography.
3. **Proposed Colour Refinements (Evolution, Not Replacement):**
   - Keep `#FAF9F6` primary background, `#FFFFFF` card surface, `#1C1C1E` primary text, `#1F5C5B` primary teal.
   - Add subtle warm-amber travel highlight (`#C68B3C` / `#FAF3E4` soft glow) and deep-teal gradient depth (`#143E3D` → `#1F5C5B` → `#2B7B79`) for hero CTAs, 3D route arcs, and active route markers.
4. **Proposed Typography Refinements:** Keep `Fraunces` + `Inter` + `JetBrains Mono`; tighten hero display rhythm using `.hero-dawn-title` / fluid `clamp(2.75rem, 5vw, 4.5rem)` with crisp `1.05` line-height and `JetBrains Mono` route telemetry tags (e.g. `BLR → GOI · 560 KM`).
5. **Proposed 3D Concepts (Using Existing `three` + `@react-three/fiber` + `@react-three/drei`):**
   - Replace/upgrade `OneDayWorld` on `Home` with an **Interactive 3D Editorial Globe / India Relief** centered on `INDIA_WAYPOINTS` (`Manali`, `Jaipur`, `Goa`, `Hampi`, `Coorg`, `Alleppey` already in `destinations.ts`) featuring glowing teal geodesic route arcs (`QuadraticBezierCurve3`), gentle mouse/scroll camera choreography, and WebGL-safe fallback.
6. **Proposed Animation Concepts:**
   - Keep `Lenis` + `GSAP ScrollTrigger` on `Home`, add staggered card/image reveals, smooth SVG route-line drawing between the 7 workflow steps (fixing the 7th-card orphan grid layout), and interactive hover previews on destination cards — all gated behind `prefers-reduced-motion`.
7. **Proposed Page-by-Page Changes:**
   - `/`: Split or full-bleed cinematic hero with 3D globe/arcs + interactive quick-preview card; 3-col value props; destination showcase; interactive sample itinerary preview; clean 7-step connected timeline; features & security trust strip.
   - `/explore`: Richer editorial filter header, smoother `motion` grid filtering, keep modal & `Plan this trip` handoff intact.
   - `/features` & `/about`: Visual UI mockups/diagrams alongside copy + cleaner spacing.
   - `/login`, `/register`, `/verify-otp`: Refined `Auth3DBackdrop` framing while keeping all inputs, 18+ DOB, Privacy checkbox, and TOTP flows 100% intact.
8. **Expected Performance Impact:** Reusing already-installed `three`, `@react-three/fiber`, `@react-three/drei`, `gsap`, `lenis`, and `motion` avoids adding heavy new bundles; lazy-loading the 3D canvas (`React.lazy` + `Suspense`) and capping DPR (`[1, 1.5]`) preserves fast First Contentful Paint.
9. **Existing Functionality at Risk:** `Home.tsx` scroll restoration (`App.tsx` + `Lenis`), `Register`/`Login` pending-trip query params (`?destination=&days=`), `App.test.tsx` (`Explore` & `CreateTrip` & `NearbyPlaces` tests), and `AuthContext` 20-min inactivity redirect (`/login?reason=inactivity_timeout`). All must remain covered by tests.

---

## CHANGES REQUIRING MY APPROVAL

Please review and approve which of the following items you want included in the redesign (none have been implemented):

1. **Unused Package Activation / Cleanup (`@react-three/drei`):** Using `@react-three/drei` helpers (e.g., `OrbitControls`, `Html`, `Float`, `Line`) in the new 3D globe vs. removing `@react-three/drei` from `package.json` if pure Three.js primitives are preferred.
2. **Home Page Layout & 7-Step Grid Restructuring:** Changing the `Home.tsx` hero and converting the 7-step "How It Works" grid (currently 3+3+1) into an interactive timeline/carousel.
3. **Colour Palette Additions:** Introducing a subtle warm-amber highlight (`#C68B3C`) and deeper teal (`#143E3D`) alongside `#1F5C5B` / `#FAF9F6` on pre-login pages.
4. **Auth Pages Backdrop (`Auth3DBackdrop.tsx`):** Updating the visual framing of `/login`, `/register`, and `/verify-otp` (no changes to form fields, 18+ DOB check, Privacy Policy consent, or TOTP 2FA logic).
5. **Missing Auth/Legal Routes (Out of Synopsis Scope unless Approved):** Confirm whether `/forgot-password`, `/reset-password`, or `/terms` should remain omitted or be added as separate tasks.
6. **Destination Photography Source:** Keeping the 6 curated Unsplash URLs in `src/utils/destinations.ts` vs. bundling local static travel images in `public/` or `src/assets/` (no new paid APIs required).

---

*End of Audit Report. Awaiting your approval before any redesign implementation begins.*

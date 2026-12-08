# Project Brief & Quotation Specification for Report Generation (For Claude)

> **Instructions for Claude:**
> Use the verified technical details, effort logs, quotation breakdown, API inventory, bug-fix history, and test results in this document to write a **polished, executive-grade Project Report & Quotation Document** for **RAAHI – AI-Based Smart Trip Planner with Automated Day-Wise Itinerary Generation (BCS586)**.
>
> - Present the **Final Project Quotation** at **₹4,000** against an estimated **Market Value of ₹15,000** (show why ₹15,000 is the realistic market rate for this full-stack + AI + 3D + OCR + GIS build, including documentation/reports and testing).
> - Keep all technical facts, file paths, endpoints, test counts, and API details strictly accurate to what is recorded below.
> - Format with clear executive summary, architecture overview, module-by-module engineering effort, financial quotation table, API cost breakdown (listing **only Gemini Paid API** as the paid API option alongside the free/open-source stack used), resolved issues log, test verification results, and current limitations.

---

## 1. Project Overview

- **Project Name:** RAAHI – AI-Based Smart Trip Planner with Automated Day-Wise Itinerary Generation
- **Course / Reference:** Mini Project (BCS586), V Semester B.E. CSE
- **Target Region & Locale:** India-only rollout (`IN`, `en-IN`, `Asia/Kolkata` IST, `INR ₹`, `DD-MM-YYYY` dates)
- **Tech Stack:**
  - **Frontend:** React 18.3.1, TypeScript 5.7.2, Vite 5.4.21, Three.js / React Three Fiber / Drei, GSAP, Lenis, Framer Motion, Leaflet.js, Vitest
  - **Backend:** FastAPI, Uvicorn, SQLAlchemy, Pydantic, Python 3.14, PyOTP, QRCode, Cryptography (Fernet), Passlib/bcrypt, python-jose (JWT), HTTPX, Pillow, `rapidocr-onnxruntime` (1.2.3), `google-generativeai`, Pytest
  - **Database:** PostgreSQL-ready (`psycopg`) with automatic SQLite fallback (`raahi_dev.db`) and startup schema auto-migration (`_ensure_migrations()`)

---

## 2. Detailed Engineering Effort & Modules Delivered

### Module 1: Pre-Login Cinematic 3D Experience & Public Website
- **Pages:** `Home` (`/`), `Explore` (`/explore`), `Features` (`/features`), `About Us` (`/about`), `Contact` (`/contact`)
- **Work Done:**
  - Built continuous scroll-driven 3D world (`OneDayWorld.tsx`) with Three.js / React Three Fiber, GSAP ScrollTrigger, and Lenis smooth scrolling.
  - Preserved consistent light theme (`#FAF9F6` background, `#1F5C5B` primary teal accent, `#1C1C1E` text).
  - Connected `Contact` form to backend persistence (`ContactMessage` table).
- **Effort:** ~10 hours

### Module 2: Authentication & Mandatory Google Authenticator 2FA Security
- **Pages & Files:** `Register.tsx`, `Login.tsx`, `VerifyOTP.tsx`, `Settings.tsx`, `auth.py`, `two_factor.py`, `auth_service.py`, `totp_service.py`, `security.py`, `rate_limit.py`
- **Work Done:**
  - Registration with India-only eligibility enforcement (`country_code == "IN"`).
  - Password hashing with `bcrypt` and JWT session tokens (`24h` access session, `5m` challenge token).
  - Mandatory Google Authenticator TOTP 2FA setup (`POST /api/v1/2fa/setup`, `POST /api/v1/2fa/verify-setup`) generating QR codes (`data:image/png;base64`) and encrypting TOTP secrets via Fernet (`TOTP_ENCRYPTION_KEY`).
  - Issued 8 single-use hashed recovery codes (`RecoveryCode` table).
  - Implemented replay protection (`last_totp_timestep`), sliding-window rate limiting (`5` failed attempts → `15-minute` lockout returning HTTP `429`), and idempotent pending-setup secret handling to prevent React 18 StrictMode double-call mismatches.
- **Effort:** ~9 hours

### Module 3: Trip Management, State/UT Search & Dynamic Budget Estimation
- **Pages & Files:** `CreateTrip.tsx`, `MyTrips.tsx`, `TripDetails.tsx`, `trips.py`, `trip_service.py`
- **Work Done:**
  - Added full coverage of **all 28 Indian States and 8 Union Territories** (`36` regions via `GET /api/v1/locations/states`) with state-scoped destination search (`GET /api/v1/locations/search?q=&state=`).
  - Replaced native `<datalist>` + browser autofill history mixing with a custom keyboard-navigable autocomplete combobox (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`, click-outside close, deduplicated results, loading/empty states).
  - Implemented dynamic backend budget estimator (`POST /api/v1/trips/estimate`) separating **daily variable costs** (stay, food, local transport, sightseeing/entry fees) from **fixed one-time costs** (intercity travel), with destination-tier and preference-tier multipliers.
  - Added database persistence for `destination_state`, `destination_latitude`, `destination_longitude`, `origin_city`, `origin_latitude`, `origin_longitude`, `travel_mode`, `vehicle_mileage_kmpl`, and `fuel_price_inr`.
- **Effort:** ~9 hours

### Module 4: OCR Screenshot Place Extraction
- **Pages & Files:** `TripPlanner.tsx`, `places.py`, `ocr_service.py`, `schemas.py`
- **Work Done:**
  - Integrated local **RapidOCR (`rapidocr-onnxruntime` v1.2.3 — PaddleOCR ONNX)** engine (`POST /api/v1/trips/{trip_id}/places/ocr-extract`).
  - Built image upload pipeline (PNG/JPG/WEBP up to 8 MB), noise/URL/timestamp regex filtering, automatic category classification (`Landmark`, `Food`, `Museum`, `Nature`, `Market`), confidence scoring, and coordinate verification via `geocode_place_accurate()`.
  - Built confirmation UI in `TripPlanner.tsx` so users review and confirm extracted candidates (`source: "ocr"`) into their trip with duplicate prevention (`409 Conflict`).
- **Effort:** ~7 hours

### Module 5: Geolocation, Nearby Essential Services & Multi-Mode Road Routing
- **Pages & Files:** `NearbyPlaces.tsx`, `TripDetails.tsx`, `LeafletMap.tsx`, `locations.py`, `location_service.py`, `googleMaps.ts`
- **Work Done:**
  - Browser Geolocation API integration + reverse geocoding (`GET /api/v1/locations/reverse`) + manual Indian city/locality search.
  - Reliable nearby POI & essential services discovery (`GET /api/v1/locations/nearby`) supporting `All`, `Landmark`, `Food`, `Museum`, `Nature`, `Market`, `Fuel`, `Hotel`, `Hospital`, `Pharmacy`, `ATM`, `Parking` across `2`, `5`, `10`, and `15 km` radii with strict Haversine distance sorting, `10-minute` TTL caching, and parallel **Nominatim bounded-viewbox** fallback when Overpass times out or returns `502`.
  - Along-route essential services (`POST /api/v1/locations/route-services`) sampling points along the trip route.
  - Multi-mode road routing (`POST /api/v1/locations/route`) via OSRM (`driving`, `cycling`, `walking`) comparing actual road distance vs. straight-line Haversine distance, plus vehicle fuel cost calculator (`Fuel = Distance ÷ Mileage`, `Cost = Fuel × Price/L`).
  - Direct **Google Maps Navigation URLs** (`google.com/maps/dir/?api=1` and `search/?api=1`) on stops, essential services, and segmented day routes.
- **Effort:** ~10 hours

### Module 6: AI + Deterministic Itinerary Generation, Reorganisation & Editing
- **Pages & Files:** `ItineraryView.tsx`, `itinerary.py`, `itinerary_service.py`
- **Work Done:**
  - Gemini-assisted itinerary generation (`gemini-flash-latest`) with automatic deterministic fallback using spatial clustering (`_cluster_into_days`) and nearest-neighbor TSP ordering (`_nearest_neighbor_order`) to minimize backtracking.
  - Automatic reorganisation when trip duration is reduced or expanded (e.g., `7 → 5 → 3 → 2 → 1 → 4` days) — preserving all confirmed places and raising packed-schedule conflict warnings (`scheduling_warnings` + user notification) instead of deleting places.
  - Drag-and-drop / up-down / day-move editing with live route distance & travel-time recalculation, calendar date labels, daily transit totals, and persistence (`PUT /api/v1/trips/{trip_id}/itinerary/save`).
- **Effort:** ~8 hours

### Module 7: Documentation, Reports, Testing & Live QA
- **Work Done:**
  - Synopsis vs. implementation feature-by-feature gap audit, root-cause reports, API & DB documentation, and this comprehensive project brief.
  - Automated backend `pytest` suite, frontend `vitest` + `tsc` + `eslint` + `vite build`, and live end-to-end API verification on Trip ID 3, OCR image upload, 2FA, and Nearby Places.
- **Effort:** ~7 hours

**Total Engineering Effort:** **~60 hours** across full-stack architecture, 3D UI, security, OCR, GIS/routing, AI planning, bug fixing, QA testing, and reporting.

---

## 3. Market Value vs. Quotation Breakdown

| Item / Deliverable | Realistic Market Value (₹) | Quoted Project Price (₹) |
|---|---:|---:|
| 3D Pre-Login Website & Responsive UI (React + Three.js + GSAP) | ₹3,000 | ₹700 |
| Authentication, JWT & Google Authenticator 2FA Security | ₹2,200 | ₹600 |
| Database Design, Migrations, Trip CRUD & Dynamic Pricing | ₹2,000 | ₹500 |
| OCR Screenshot Place Extraction Pipeline (RapidOCR ONNX) | ₹2,000 | ₹500 |
| Geolocation, 36-Region Search, OSRM Routing & Essential Services | ₹2,500 | ₹650 |
| AI + Deterministic Day-Wise Itinerary & Reorganisation Engine | ₹2,000 | ₹600 |
| Testing, Debugging, Live Verification & Technical Reports | ₹1,300 | ₹450 |
| **Total** | **₹15,000** | **₹4,000** |

> **Summary:** Commercial/freelance market value for a full-stack application of this scope (with 3D UI, TOTP 2FA, local OCR, GIS routing, AI planning, test suites, and technical reports) is **~₹15,000** (and higher at agencies). The **₹4,000** quotation reflects an academic/student-friendly rate (~73% below standard ₹15,000 market value).

---

## 4. APIs & Engines Used (Free Stack vs. Gemini Paid API)

### A. Free / Open-Source APIs & Local Engines Used (₹0)
1. **OpenStreetMap Nominatim** (`nominatim.openstreetmap.org`): Geocoding, 28-state/8-UT search, reverse geocoding, and bounded-viewbox nearby POI & essential service discovery.
2. **OpenStreetMap Overpass API** (`overpass-api.de`): Nearby POI queries with automatic Nominatim fallback on timeout/`502`.
3. **OSRM Router** (`router.project-osrm.org`): Road distance, route geometry, and travel duration calculation.
4. **Google Maps Universal Navigation URLs**: Turn-by-turn external navigation links (`google.com/maps/dir/?api=1`) requiring no API key.
5. **RapidOCR (`rapidocr-onnxruntime` v1.2.3)**: Local on-CPU PaddleOCR ONNX inference for screenshot text extraction (₹0 per image).
6. **Leaflet.js + OpenStreetMap Tiles**: Interactive route and marker maps (₹0).

### B. Only Paid API Recommended for Production Scale: **Google Gemini Paid API**
- **Current State:** Running on **Gemini API Free Tier** (`gemini-flash-latest` via `GEMINI_API_KEY`), which is capped at **5 requests/minute (RPM)** and **20 requests/day (RPD)**. When quota returns `429`, RAAHI automatically falls back to the deterministic geographic itinerary planner.
- **Paid Upgrade (Gemini API Pay-as-you-go):**
  - **Only Paid API needed for our workflow:** Enabling billing on **Google Gemini API (`gemini-flash-latest` / Gemini Flash)** for AI day-wise itinerary generation.
  - **Estimated Cost:** Billed per token (pay-as-you-go), costing roughly **₹0.01–₹0.05 per itinerary generation** (~**₹50–₹200/month** for typical project/demo/small-app traffic), removing the 5 RPM / 20 RPD free-tier bottleneck.

---

## 5. Technical Errors Faced & Resolved (10 Root-Cause Fixes)

1. **Overpass `502 Bad Gateway` / `ReadTimeout`:** Returned `0` places for `Subramanyapura, Bengaluru`. Fixed with `5.5s` Overpass timeout + parallel Nominatim bounded-viewbox fallback + HTTP `503` retry handling.
2. **React 18 StrictMode Double `/2fa/setup` Call:** Generated two different TOTP secrets on mount, causing `"Invalid or expired Google Authenticator code."` Fixed by making `generate_totp_setup` idempotent for pending setups + `cancelled` guard in `VerifyOTP.tsx` + `±60s` window.
3. **Legacy `InvalidToken` & `totp_enabled = 0` Login Bypass:** Fixed `auth_service.py` so every account completes 2FA setup/verification and safely resets unreadable legacy secrets.
4. **SQLAlchemy `InvalidRequestError` on Deleted `ItineraryItem`:** Fixed by calling `trip.itinerary_items.clear(); db.flush()` in `_persist_itinerary()`.
5. **`Place` Model Column Mismatch (`OperationalError`):** Removed route-only columns from `Place` (kept on `ItineraryItem`).
6. **Chrome `<datalist>` + Autofill Mixing (`bangalore`, `goa`):** Replaced `<datalist>` with a custom `autoComplete="off"` keyboard-navigable combobox in `CreateTrip.tsx`.
7. **`Karnataka, Karnataka` Duplicate Label:** Fixed `handleSelectOrigin` in `NearbyPlaces.tsx` and canonical state normalization in `location_service.py`.
8. **Destination State Carry-Over on `PATCH /trips/{id}`:** Prevented old `trip.destination_state` from overriding geocoding when `destination` is changed without a new state.
9. **Duration Reduction Dropping Stops:** Replaced truncation (`day_number > trip.days`) with geographic clustering + nearest-neighbor reorganisation across the new day count + conflict warnings.
10. **OSRM Demo Walking/Cycling Speeds:** Added realistic `walking` (`4.8 km/h`) and `cycling` (`16.0 km/h`) duration scaling over OSRM road distances.

---

## 6. Verified Test Results

- **Backend `pytest` Suite (`pytest app/tests -v`):** **5/5 passed**
  - `test_india_only_eligibility_enforced`
  - `test_full_registration_totp_setup_and_mandatory_2fa_login` (including replay guard, single-use recovery code, and 5-attempt `429` lockout)
  - `test_haversine_distance_accuracy`
  - `test_trip_dates_reorganisation_pricing_and_delete`
  - `test_duration_reduction_expansion_pricing_and_ownership` (including `7→5→3→2→1→4` day reorganisation, 36 states/UTs, dynamic budget estimate, and cross-user `404` ownership isolation)
- **Frontend Verification Suite:**
  - `tsc --noEmit`: **0 errors**
  - `eslint .`: **0 errors, 0 warnings**
  - `vitest run`: **5/5 passed**
  - `vite build`: **succeeded**
- **Live End-to-End API Verification (`http://127.0.0.1:8000`):**
  - **OCR Screenshot Test:** Rendered PNG (`Lalbagh Botanical Garden`, `Cubbon Park`) → HTTP `200`, `RapidOCR (PaddleOCR ONNX)` extracted **2** geocoded candidates (`0.86` & `0.87` confidence).
  - **Trip ID 3 Route & Fuel Test:** `Bengaluru → Manali, Himachal Pradesh` → `2,566.07 km` road (`2,142.97 km` straight-line), `1,868 min` driving, `9,623 min` cycling, `32,076 min` walking; `15 km/L @ ₹100/L` → `171.07 L = ₹17,107`; `4` Fuel stations & `10` Hotels near Manali; itinerary reorder & save persisted (`18.47 km` & `22.8 km` legs).
  - **Nearby Places City Searches (`5 km`):** `Bengaluru` (`25` places), `Mysuru` (`25` places), `Goa` (`6` places), `Manali` (`15` places); `Subramanyapura (10 km)` returned `25` places across all categories (`Landmark`, `Food`, `Museum`, `Nature`, `Market`).

---

## 7. Current Limitations

1. **PostgreSQL Offline Locally:** Runs on SQLite (`raahi_dev.db`) when PostgreSQL on `localhost:5432` is not started.
2. **Gemini Free-Tier Quota:** Capped at `5 RPM` / `20 RPD`; requires upgrading to **Gemini Paid API** to remove rate-limit fallbacks.
3. **Provider Metadata:** Highway toll charges and commercial star ratings are not provided by free OSM endpoints (clearly labeled as unavailable/excluded).
4. **TOTP Clock Sync:** Google Authenticator requires phone and server clocks within `±60` seconds.
5. **UI Click-Through Scope:** Automated unit, build, and live API E2E tests passed; interactive Chrome DevTools browser automation was not attached in the final pass.

# RAAHI – Smart Travel Planner

> **Academic Project Title (BCS586):** AI-Based Smart Trip Planner with Automated Day-Wise Itinerary Generation  
> **Institution:** APS College of Engineering, Bengaluru (Affiliated to Visvesvaraya Technological University, Belagavi)

RAAHI is a full-stack travel planning platform designed for travellers in India (`en-IN`, `Asia/Kolkata` IST, `INR ₹`). It transforms scattered travel ideas—saved screenshots, notes, and manual place entries—into structured, editable day-wise itineraries plotted on interactive OpenStreetMap routes, secured with mandatory Google Authenticator TOTP two-factor authentication.

---

## Key Features

- **Cinematic Chapter-Scrolling Public Experience**: 6-chapter editorial landing page built with React Three Fiber (`Three.js` 3D Indian circuit globe), GSAP ScrollTrigger, and Motion.
- **Public Discovery & Information Pages**: Explore Indian destinations (`/explore`), platform features (`/features`), academic & product background (`/about`), and contact form (`/contact`).
- **Google Authenticator 2FA (TOTP)**:
  - Registration creates an India-eligible account and redirects to QR + manual-key authenticator setup (`/verify-otp?mode=setup`).
  - 2FA activates only after verifying a valid 6-digit TOTP code and issues 8 hashed one-time recovery codes.
  - Every subsequent login with email & password requires mandatory 6-digit TOTP (or recovery code) verification (`/verify-otp?mode=login`) before issuing a full-access JWT.
  - Encrypted TOTP secrets at rest (Fernet), replay protection (`last_totp_timestep`), sliding-window rate limiting, and password-confirmed security settings (`/settings`).
- **Trip Planner with Manual Entry + OCR Screenshot Extraction**:
  - Two-column desktop workspace (`/trips/:tripId/planner`) with manual place entry, category filtering (`Landmark`, `Food`, `Museum`, `Nature`, `Market`), duplicate detection, and live Leaflet/OpenStreetMap markers.
  - Upload travel screenshots for OCR place extraction (`PaddleOCR` when installed, with graceful heuristic fallback) and confirm candidates before adding.
- **AI-Assisted Day-Wise Itinerary Generation & Editing**:
  - Generates structured day-wise plans via Gemini API (`GEMINI_API_KEY`) or deterministic proximity-balanced fallback.
  - Drag-and-drop reordering, up/down controls, move-between-days selector, delete stops, unsaved-changes indicator, and day-coloured route polylines on OpenStreetMap (`/trips/:tripId/itinerary`).

---

## Project Structure

```text
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── .env.example
├── public/
│   └── favicon.svg
├── src/
│   ├── app/                  # App.tsx, router.tsx, providers.tsx
│   ├── api/                  # Fetch client & token storage
│   ├── components/           # common/, navigation/, modals/, maps/, 3d/
│   ├── features/auth/        # AuthContext
│   ├── pages/
│   │   ├── public/           # Home, Explore, Features, About, Contact, PrivacyPolicy
│   │   ├── auth/             # Register, Login, VerifyOTP
│   │   └── dashboard/        # Dashboard, MyTrips, CreateTrip, TripPlanner, ItineraryView, TripDetails, NearbyPlaces, Notifications, Profile, Settings
│   ├── services/             # authService.ts, tripService.ts
│   ├── styles/               # variables.css, typography.css, animations.css, components.css, global.css
│   ├── types/                # TypeScript domain types
│   └── utils/                # India formatting (INR/IST) & curated Indian destinations
└── backend/
    ├── requirements.txt
    ├── .env.example
    └── app/
        ├── main.py
        ├── config/           # Pydantic settings
        ├── core/             # Security (JWT, bcrypt, Fernet, recovery codes), deps, rate_limit
        ├── database/         # SQLAlchemy PostgreSQL primary + automatic SQLite dev fallback
        ├── models/           # SQLAlchemy ORM models
        ├── schemas/          # Pydantic v2 request/response schemas
        ├── routers/          # auth, two_factor, users, trips, places, itinerary
        ├── services/         # auth_service, totp_service, trip_service, itinerary_service, ocr_service
        └── tests/            # Pytest suites for Auth/2FA and Trips/OCR/Itinerary
```

---

## Setup & Running Locally

You can run RAAHI in either of two modes:

### Option A: All-in-One Express + Vite Server (Quick Start)

```bash
npm install
copy .env.example .env
npm run dev
```

- Serves both `/api/v1` (in-memory Express backend) and the Vite React frontend on `http://localhost:3000`.

### Option B: FastAPI Backend + Vite Proxy (Full Database Persistence)

1. **Backend (FastAPI)**

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

- **Database**: Connects to `DATABASE_URL` (PostgreSQL) by default and automatically falls back to SQLite (`raahi_dev.db`) if PostgreSQL is not running locally.
- **API Docs**: Available at `http://127.0.0.1:8000/docs`.

2. **Frontend (Vite Dev Server proxying `/api` to FastAPI)**

```bash
npm install
# PowerShell:
$env:VITE_PROXY_TARGET="http://127.0.0.1:8000"; npx vite --port 5173
```

- Opens on `http://localhost:5173` and proxies `/api` requests to FastAPI on `http://127.0.0.1:8000`.
- Alternatively, set `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1` in `.env`.

---

## Verification Commands

```bash
# Frontend
npm run typecheck
npm run lint
npm run test
npm run build

# Backend
backend\.venv\Scripts\python.exe -m pytest backend\app\tests -v
```

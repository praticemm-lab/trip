# Changelog — RAAHI Smart Travel Planner

## Deleted (Google Stitch Cleanup)
Removed all static Google Stitch HTML prototypes and `lh3.googleusercontent.com/aida/...` Stitch-generated image references:
- `landing_page/code.html` (and folder)
- `sign_in/code.html` (and folder)
- `dashboard/code.html` (and folder)
- `explore_destinations/code.html` (and folder)
- `trip_planner/code.html` (and folder)
- `itinerary_view/code.html` (and folder)

## Created
### Frontend (`React + TypeScript + Vite`)
- Configuration: `package.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `index.html`, `.env.example`, `.gitignore`, `public/favicon.svg`
- Design System (`src/styles/`): `variables.css`, `typography.css`, `animations.css`, `components.css`, `global.css`
- Core App (`src/app/`): `App.tsx`, `router.tsx`, `providers.tsx`
- API & Services: `src/api/client.ts`, `src/services/authService.ts`, `src/services/tripService.ts`, `src/features/auth/AuthContext.tsx`
- Shared Components: `BrandMark.tsx`, `StatusBanner.tsx`, `Modal.tsx`, `PublicNavbar.tsx`, `PublicFooter.tsx`, `AppNavbar.tsx`, `LeafletMap.tsx`, `TravelGlobeScene.tsx`
- Public Pages: `Home.tsx` (6-chapter cinematic scroll), `Explore.tsx`, `Features.tsx`, `About.tsx`, `Contact.tsx`
- Auth Pages: `Register.tsx`, `Login.tsx`, `VerifyOTP.tsx`, `ForgotPassword.tsx`
- Authenticated Pages: `Dashboard.tsx`, `MyTrips.tsx`, `CreateTrip.tsx`, `TripPlanner.tsx` (manual + OCR), `ItineraryView.tsx`, `TripDetails.tsx`, `NearbyPlaces.tsx`, `Notifications.tsx`, `Profile.tsx`, `Settings.tsx`
- Tests: `src/test/setup.ts`, `src/test/App.test.tsx`

### Backend (`FastAPI + SQLAlchemy`)
- Configuration & DB: `backend/requirements.txt`, `backend/.env.example`, `backend/app/config/settings.py`, `backend/app/database/session.py`
- Security & Rate Limiting: `backend/app/core/security.py`, `backend/app/core/rate_limit.py`, `backend/app/core/deps.py`
- Models & Schemas: `backend/app/models/models.py`, `backend/app/schemas/schemas.py`
- Services: `auth_service.py`, `totp_service.py`, `trip_service.py`, `itinerary_service.py`, `ocr_service.py`
- Routers: `auth.py`, `two_factor.py`, `users.py`, `trips.py`, `places.py`, `itinerary.py`, `backend/app/main.py`
- Tests: `backend/app/tests/test_auth_and_2fa.py`, `backend/app/tests/test_trips_and_itinerary.py`

# ProofOps AI

ProofOps AI is an evidence-first facility operations MVP. The core workflow is:

`Incident → AI Analysis → Blind Spot Detection → Work Order → Maintenance → Evidence → AI Verification → Supervisor Approval → Operational Intelligence`

**Tagline:** Every Task Needs Proof.

## Requirements

- Node.js 20 or newer
- npm
- Supabase project (PostgreSQL + Storage + Auth)
- Gemini API key for live multimodal AI analysis
- Vercel account for deployment

## Local setup

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Copy the environment template:

   ```powershell
   Copy-Item .env.example .env.local
   ```

3. Fill `.env.local`:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_ANON_KEY=
   SUPABASE_SERVICE_ROLE_KEY=
   GEMINI_API_KEY=
   ```

   Never commit `.env.local` or real credentials.

4. Apply the Supabase migration and seed data:

   ```powershell
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   npx supabase db seed
   ```

   The migration creates the core tables, Row Level Security policies, and the private `proofops-evidence` storage bucket.

5. Start the application:

   ```powershell
   npm run dev
   ```

   Open `http://localhost:3000`.

## Demo & Authentication Mode

- **Authenticated mode:** Sign in at `/login` using a Supabase Auth account linked to a row in `profiles`.
- **Demo Workspace mode:** Without an active Supabase Auth session, the app operates inside the seeded Demo Organization (`Demo Facility Operations`) using a server-side role cookie (`Supervisor`, `Technician`, or `Manager` selectable in the sidebar or `/login`).
- Server-side role checks restrict work-order creation, asset creation, and final verification decisions (`verified` / `needs_rework`) to `supervisor` and `manager` roles. AI recommendations are never the final approval.
- Without Supabase or Gemini keys, the app falls back to clearly labeled seeded demo data and deterministic analysis.

## Main routes

- `/dashboard` — Operations KPIs, recent incidents, recurring alerts, and audit log
- `/incidents` — Searchable and filterable incident list
- `/incidents/new` — Incident reporting with photo upload and AI analysis
- `/incidents/[id]` — Incident detail, blind-spot detection, and work-order generation
- `/work-orders` — SOP checklist execution, notes, and completion photo submission
- `/verification` — Side-by-side before/after evidence, AI review, and supervisor approval
- `/intelligence` — 30-day recurring problem detection and category/location charts
- `/assets` — Asset registry and per-asset incident history
- `/dispatch` — Automatic technician scheduling and GPS live tracking map
- `/integrations` — WhatsApp Business, IoT sensor telemetry, ERP & CMMS connectors
- `/evaluation` — 10-scenario measurable test suite (time saved marked unmeasured until human-timed trials)
- `/settings` — Organization settings, verification thresholds, GPS geofence, and connector status
- `/login` — Supabase Auth sign-in and quick demo role entry

## API endpoints

- `POST /api/analyze-incident`
- `GET, POST /api/incidents`
- `GET, PATCH /api/incidents/[id]`
- `POST /api/generate-work-order`
- `PATCH /api/work-orders/[id]`
- `POST /api/verify-evidence`
- `POST /api/verifications/[id]/decision`
- `GET /api/recurring-analysis`
- `GET, POST /api/assets`
- `GET, POST /api/auth/role`
- `GET, PATCH /api/settings`
- `GET, PATCH /api/integrations`
- `GET, POST /api/integrations/whatsapp`
- `GET, POST /api/integrations/iot`
- `GET, POST /api/integrations/erp-cmms`
- `POST /api/scheduling/auto-assign`
- `GET, POST /api/tracking/gps`
- `GET, POST, PATCH /api/evaluation`

## Validation

```powershell
npm run lint
npx tsc --noEmit
npm run build
```

## Deployment

Deploy to Vercel, add the environment variable names from `.env.example`, and confirm `supabase/migrations/20261201000000_initial_schema.sql` and `supabase/seed.sql` are applied to the target Supabase project.

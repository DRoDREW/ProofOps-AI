# ProofOps AI

ProofOps AI is an evidence-first facility operations MVP. The core workflow is:

`Incident → AI Analysis → Blind Spot Detection → Work Order → Maintenance → Evidence → AI Verification → Supervisor Approval`

## Requirements

- Node.js 20 or newer
- npm
- Supabase project
- Gemini API key for live AI analysis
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

4. Apply the Supabase migration:

   ```powershell
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   npx supabase db seed
   ```

   The migration also creates the private `proofops-evidence` storage bucket.

5. Start the application:

   ```powershell
   npm run dev
   ```

Open `http://localhost:3000`.

## Demo mode

Without Supabase and Gemini environment values, the application shows clearly labeled seeded/demo screens and deterministic AI fallback behavior. Live Supabase configuration requires authenticated users with a matching row in `profiles`.

The demo uses the AC-003 recurring incident scenario and does not make repair or safety claims.

## Validation

```powershell
npm run lint
npm run build
```

## Main routes

- `/dashboard`
- `/incidents`
- `/incidents/new`
- `/work-orders`
- `/verification`
- `/intelligence`

## Database

The baseline migration is at `supabase/migrations/20261201000000_initial_schema.sql`. Demo records are at `supabase/seed.sql`.

Server-side role checks restrict supervisor decisions to `supervisor` and `manager` profiles. AI recommendations are never the final approval.

## Deployment

Deploy to Vercel, add the environment variable names from `.env.example`, and confirm the Supabase migration and storage bucket are applied to the target project.

# SpareLink 360 — Phase 1 starter

A responsive web-app starter for a hyperlocal industrial spare-parts discovery network, beginning with the Nagpur / MIHAN / MIDC pilot region.

## Phase 1 scope
- Project foundation and responsive landing / account screen
- Supabase connection configuration
- Initial database schema for profiles, organizations, memberships, inventory, requests and seller responses
- Core data model supports per-item visibility (`private`, `network`, `public`)
- Inventory conditions include new, unused surplus, used, refurbished and repaired

## Requirements
- Node.js 20 or newer
- npm
- Supabase account/project

## Run locally
1. Install Node.js from https://nodejs.org/
2. Open this folder in VS Code.
3. Open the VS Code terminal and run:

   ```bash
   npm install
   ```

4. Copy `.env.example` to `.env`.
5. In Supabase, create a project. Copy the Project URL and publishable/anon key into `.env`.
6. In Supabase SQL Editor, run `supabase/schema.sql`.
7. Start the site:

   ```bash
   npm run dev
   ```

8. Open the local URL printed by Vite, usually `http://localhost:5173`.

## Important
- Do not put a Supabase `service_role` key in frontend code.
- Never commit `.env` to GitHub.
- The current signup screen creates an authentication account. Organization creation and secure onboarding will be connected in the next implementation step.
- Demo inventory and business records must be clearly labelled as sample data until real businesses authorize their listings.
- Do not show a seller's private contact details to every visitor.

## Planned next modules
1. Secure organization onboarding and membership creation
2. Inventory CRUD, image upload and per-item visibility controls
3. Search and exact part-number matching
4. Distance calculation and map results
5. Buyer requests, seller responses and controlled contact reveal
6. Admin verification workflow

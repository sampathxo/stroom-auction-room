<div align="center">

<img src="public/assets/stroom-logo.png" alt="STROOM – STRANGERS.ROOM" width="130" height="130" />

# STROOM – THE AUCTION ROOM

### **STRANGERS ROOM OFFICIAL MEGA AUCTION PLATFORM**

*An ultra-premium, real-time cricket mega-auction platform featuring a Public Live Broadcast Portal, a Private Auctioneer Control Room, 10 Custom Franchises, 26 Auction Sets, and a Validated 400-Player Catalogue backed by Supabase PostgreSQL, Auth & Realtime.*

[![Live Portal](https://img.shields.io/badge/LIVE_PORTAL-stroom--auction--room.netlify.app-D4AF37?style=for-the-badge&logo=netlify&logoColor=090A0D)](https://stroom-auction-room.netlify.app/)
[![Admin Console](https://img.shields.io/badge/ADMIN_CONSOLE-%2Fadmin%2Flogin-18181B?style=for-the-badge&logo=supabase&logoColor=3ECF8E)](https://stroom-auction-room.netlify.app/admin/login)
[![React 19](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_%2B_Realtime-1C1C1C?style=for-the-badge&logo=supabase&logoColor=3ECF8E)](https://supabase.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-0F172A?style=for-the-badge&logo=tailwind-css&logoColor=38BDF8)](https://tailwindcss.com/)

</div>

---

## Dashboard Posters & Live Showcase

### Live Broadcast Room (Public Read-Only Portal)
Real-time live lot stage, remaining player counters, 26-set progression, and live hammer/bid history stream synchronized across browsers via **Supabase Realtime**.

<p align="center">
  <img src="docs/screenshots/live-auction-room.png" alt="STROOM Live Auction Room Dashboard" width="100%" />
</p>

### 10 Official Franchises & Purse Tracker
Each franchise starts with a **₹120.00 Cr** (`1,200,000,000` INR) purse, **25-player** squad cap, **8-overseas** limit, role breakdowns (`BAT`, `WK`, `AR`, `BOWL`), and live compliance indicators.

<p align="center">
  <img src="docs/screenshots/franchise-directory.png" alt="10 Official STROOM Franchises & Purses" width="100%" />
</p>

### 400-Player Master Catalogue & Point System
Full searchable, filterable 400-player catalogue extracted from `STROOM_Final_Auction_Catalogue_400.pdf` preserving original player order, STROOM rating scale (`10 → 6`), base prices (`₹2.00 Cr` to `₹30 Lakh`), nationality badges, and Deccan Chargers Legends (`★`).

<p align="center">
  <img src="docs/screenshots/player-catalogue.png" alt="400-Player Master Catalogue" width="100%" />
</p>

<table>
  <tr>
    <td width="50%">
      <p align="center"><strong>26-Set Official Auction Sequence & Rules</strong></p>
      <img src="docs/screenshots/auction-schedule.png" alt="Auction Schedule & Franchise Rules" width="100%" />
    </td>
    <td width="50%">
      <p align="center"><strong>Private Auctioneer Console Login (Supabase Auth)</strong></p>
      <img src="docs/screenshots/admin-console-login.png" alt="STROOM Admin Console Login" width="100%" />
    </td>
  </tr>
</table>

---

## Official 10 STROOM Franchises

All 10 official franchise crests extracted directly from `STROOM_The_Auction_Room_10_Team_Logos.pdf` in official sequence:

| # | Crest | Franchise | Code | City | Initial Purse | Max Squad | Max Overseas |
| :-: | :-: | :--- | :---: | :--- | :---: | :---: | :---: |
| 1 | <img src="public/assets/teams/hyderabad.png" width="36" /> | **Hyderabad** | `HYD` | Hyderabad | ₹120.00 Cr | 25 | 8 |
| 2 | <img src="public/assets/teams/chennai.png" width="36" /> | **Chennai** | `CHE` | Chennai | ₹120.00 Cr | 25 | 8 |
| 3 | <img src="public/assets/teams/bengaluru.png" width="36" /> | **Bengaluru** | `BLR` | Bengaluru | ₹120.00 Cr | 25 | 8 |
| 4 | <img src="public/assets/teams/kolkata.png" width="36" /> | **Kolkata** | `KOL` | Kolkata | ₹120.00 Cr | 25 | 8 |
| 5 | <img src="public/assets/teams/mumbai.png" width="36" /> | **Mumbai** | `MUM` | Mumbai | ₹120.00 Cr | 25 | 8 |
| 6 | <img src="public/assets/teams/lucknow.png" width="36" /> | **Lucknow** | `LKN` | Lucknow | ₹120.00 Cr | 25 | 8 |
| 7 | <img src="public/assets/teams/rajasthan.png" width="36" /> | **Rajasthan** | `RAJ` | Jaipur | ₹120.00 Cr | 25 | 8 |
| 8 | <img src="public/assets/teams/delhi.png" width="36" /> | **Delhi** | `DEL` | New Delhi | ₹120.00 Cr | 25 | 8 |
| 9 | <img src="public/assets/teams/punjab.png" width="36" /> | **Punjab** | `PUN` | Mohali | ₹120.00 Cr | 25 | 8 |
| 10 | <img src="public/assets/teams/gujarat.png" width="36" /> | **Gujarat** | `GUJ` | Ahmedabad | ₹120.00 Cr | 25 | 8 |

---

## Key Capabilities

### 1. Public Live Auction Portal (Read-Only, Zero Login)
- **Live Room (`/`)**: Real-time lot stage, leading team/bid highlight, room status (`IDLE`, `LIVE`, `PAUSED`, `SOLD`, `UNSOLD`, `COMPLETED`), live bid history ticker, and 10-team purse strip.
- **Team Directory & Squad Pages (`/teams`, `/teams/:teamId`)**: Interactive roster breakdown per franchise with role & country filters, purse spent, remaining slots, and overseas compliance meter.
- **400-Player Catalogue (`/players`)**: Instant search and multi-facet filtering across Set (`M1`–`UBO3`), Role, Country, Origin (`India` / `Overseas`), Status, STROOM Rating, and Deccan Legends (`★`).
- **Public Results & Rules (`/results`, `/rules`)**: Partitioned Sold / Unsold / Available views, immutable bid feed, STROOM point breakdown, and full 26-set schedule.

### 2. Private Admin Console (Role-Protected via Supabase Auth)
- **Admin Overview (`/admin`)**: Real-time KPIs across 400 players, 10 franchises, total money spent, remaining purses, and recent room activity.
- **Live Auction Control Room (`/admin/auction`)**:
  - Paddle increment pad (`+₹10L`, `+₹25L`, `+₹50L`, `+₹1 Cr`, custom lakhs) with live team eligibility checks & undo bid.
  - **Random & Free Selection**: Stage **any** player from **any** set (`Switch Set` dropdown) or click **Random Player** (`Shuffle`) to draw an eligible player directly onto the live stage.
  - **Direct Hammer Modal (`SOLD` / `UNSOLD`)**: Atomic franchise assignment with purse solvency, max 25 squad size, max 8 overseas, and base-price floor enforcement.
  - **Pause / Resume, Set Advancement & Reopen**: Advance sets when resolved or reopen completed sets with audit logging.
- **Admin Player Pool (`/admin/players`)**: Filter across all 400 players with one-click **Random Pick**, **Stage**, **SOLD**, **UNSOLD**, and **Re-Open Unsold Pool** for Accelerated Rounds.
- **Sale Reversal & Audit Logs (`/admin/history`, `/admin/reports`)**: Authorized correction workflow returning exact INR purse refunds, restoring squad/role counts, preserving completed set status, and appending immutable audit records.

---

## PostgreSQL Database & Security Architecture

Direct client `INSERT`, `UPDATE`, and `DELETE` privileges are revoked from `anon` and `authenticated` roles. Every state-changing auction action executes atomically inside **PostgreSQL `SECURITY DEFINER` RPCs** guarded by `assert_authorized_admin()` (`public.users.role = 'admin'`) and deterministic `FOR UPDATE` row locks.

```mermaid
flowchart LR
  Public["Public Viewer (anon)"] -->|SELECT Read-Only RLS| DB["Supabase PostgreSQL"]
  Admin["Authorized Admin (JWT)"] -->|SELECT + RPC Calls| Auth["assert_authorized_admin()"]
  Auth -->|FOR UPDATE Transaction| RPCs["confirm_player_sale / reverse_player_sale / bring_player_to_stage / place_live_bid"]
  RPCs --> DB
  DB -->|postgres_changes| Realtime["Supabase Realtime WebSockets"]
  Realtime -->|Live Updates| Public
  Realtime -->|Live Updates| Admin
```

### Core Database Tables (`supabase/migrations/001_stroom_auction_schema.sql`)
- `public.users` — Supabase Auth role profiles (`admin` / `viewer`)
- `public.teams` — 10 franchises (`₹120 Cr` = `1,200,000,000` INR, max 25 squad, max 8 overseas)
- `public.auction_sets` — All 26 official sets (`M1`..`UBO3`) in exact order
- `public.players` — All 400 unique players with integer INR base/sold prices and sale consistency constraints
- `public.squads` — Single-team ownership enforced via `UNIQUE(player_id)`
- `public.auction_history` — Immutable append-only event stream (protected by `BEFORE UPDATE OR DELETE` trigger)
- `public.auction_settings` — Singleton live stage & room state (`id = 'live'`)
- `public.audit_logs` — Private admin-only immutable compliance trail

---

## 400-Player PDF Extraction & Validation Pipeline

- **Source Document**: `STROOM_Final_Auction_Catalogue_400.pdf`
- **Extraction Script**: `scripts/extract_catalogue.py` (PyMuPDF table extraction)
- **Logo Extractor**: `scripts/extract_logos.py` (extracts all 10 official franchise logos into `public/assets/teams/`)
- **Validated Dataset (`exports/stroom_validation_report.json`)**:
  - **400** unique players (`254` Indian, `146` Overseas, `7` Deccan Legends)
  - **26** official auction sets (`M1`–`M2`, `BA1`–`BA4`, `AR1`–`AR4`, `WK1`–`WK3`, `BO1`–`BO5`, `UBA1`–`UBA2`, `UAR1`–`UAR2`, `UWK1`, `UBO1`–`UBO3`)
  - **0** duplicate IDs, **0** duplicate names, **0** set mismatches, **0** unclear rows

---

## Project Structure

```text
├── public/assets/
│   ├── stroom-logo.png                # Official STROOM – STRANGERS.ROOM crest
│   └── teams/*.png                    # 10 extracted official franchise logos
├── docs/screenshots/                  # Live production dashboard screenshots
├── exports/                           # Validated 400-player CSV, JSON & audit reports
├── scripts/
│   ├── extract_catalogue.py           # PDF -> validated 400-player CSV/JSON pipeline
│   ├── extract_logos.py               # PDF -> 10 official franchise logo assets
│   ├── seed-supabase.ts               # Validated Supabase seeder & SQL generator
│   └── e2e-browser-check.mjs          # Headless Chrome Playwright UI & guard verification
├── supabase/
│   ├── migrations/
│   │   ├── 001_stroom_auction_schema.sql
│   │   ├── 002_stroom_auction_controls_rpc.sql
│   │   ├── 003_grant_select_privileges.sql
│   │   └── 004_remove_withdrawal_concept.sql
│   └── seed.sql                       # Idempotent 10 teams, 26 sets & 400 players SQL seed
└── src/
    ├── components/                    # Reusable auction, admin, team, player & layout UI
    ├── data/                          # Validated catalogue JSON, teams & loaders
    ├── hooks/                         # Supabase Realtime hooks (teams, players, sets, bids, logs)
    ├── lib/                           # Typed Supabase client & snake_case/camelCase mappers
    ├── pages/                         # Public portal pages & private admin dashboard pages
    ├── services/                      # Auth, Auction RPCs, Player, Team & Import services
    ├── types/                         # Strict TypeScript domain & Supabase Database types
    └── utils/                         # INR currency formatters, auction rules & validation
```

---

## Quick Start & Deployment

### 1. Environment Setup
Create `.env.local` (never commit secret or `service_role` keys):

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

### 2. Provision Supabase PostgreSQL
Run in order in **Supabase Dashboard → SQL Editor**:
1. `supabase/migrations/001_stroom_auction_schema.sql`
2. `supabase/migrations/002_stroom_auction_controls_rpc.sql`
3. `supabase/migrations/003_grant_select_privileges.sql`
4. `supabase/migrations/004_remove_withdrawal_concept.sql`
5. `supabase/seed.sql`

Promote your admin user in SQL Editor:
```sql
INSERT INTO public.users (id, email, display_name, role)
SELECT id, email, 'STROOM Admin', 'admin'
FROM auth.users
WHERE email = 'your-admin@example.com'
ON CONFLICT (id) DO UPDATE SET role = 'admin';
```

### 3. Run Locally & Verify

```bash
npm install
npm run dev        # Start local Vite dev server (http://localhost:5173)
npm test           # Run Vitest unit & E2E RLS/RPC simulation tests
npm run lint       # Run Oxlint checks
npm run build      # Type-check & build production bundle
```

### 4. Netlify Deployment
Configured via `netlify.toml` (`npm run build`, publish `dist/`, SPA `/* -> /index.html` redirect). Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Netlify Environment Variables.

---

<div align="center">
  <strong>STROOM – THE AUCTION ROOM</strong> • Built for real-time franchise auction precision.
</div>

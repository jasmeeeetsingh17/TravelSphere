# TravelSphere

Small-group trips across India. Travellers find a trip, hold seats on a fixed departure date and follow their booking. Staff run the catalogue, dates, bookings and customers from a separate admin panel.

One TypeScript codebase, server-rendered, with a PostgreSQL database.

| Traveller site | Admin panel (`/admin`) |
| --- | --- |
| Search and filter trips by place, month, price, length and style | Dashboard with requests to answer, revenue and seats sold |
| Trip pages with day-by-day plans, live seat counts and reviews | Bookings: confirm, cancel, complete, search, CSV export, phone bookings |
| Accounts, saved trips, booking requests and cancellations | Departures: dates, capacity, special prices, passenger lists |
| Reviews, only after a completed trip | Trips: full editor, drafts, publish and archive, AI drafts |
| "Help me choose" suggestions | People: staff access and suspensions. Reviews. Analytics |

## Run it

You need Node.js 22.22 or newer. There is no database to install.

```bash
npm install
npm run db:seed
npm run dev
```

Open http://localhost:5173. Demo sign-ins for the admin and a traveller are at the top of `scripts/seed.ts`.

Stop `npm run dev` before running `db:seed` or `admin`: the built-in database allows one program at a time, and the script will tell you if it is busy.

## Stack

| Area | Choice | Why |
| --- | --- | --- |
| Web and API | React Router 8 (framework mode), React 19 | Pages, data loading and form actions in one place, rendered on the server |
| Database | PostgreSQL with Drizzle ORM | Seats and money need transactions and constraints |
| Local database | PGlite | Real PostgreSQL inside Node, so a fresh clone just runs |
| Validation | Zod | Every form is checked on the server |
| Styling | Tailwind CSS 4 | Design tokens in `app/app.css`, light and dark |
| AI | Google Gemini (optional) | Drafts trips for staff and picks trips for visitors |
| Tests | Vitest | Run against a real in-memory PostgreSQL |

## How it is organised

```
app/
  db/          schema.ts (all tables), client.server.ts (connection), demo catalogue
  server/      business rules: auth, trips, bookings, reports, AI
  lib/         formatting, validation and small shared helpers
  components/  shared interface pieces
  routes/      site/ (public), account/ (signed in), admin/ (staff), auth/
drizzle/       SQL migrations, generated from the schema
scripts/       seed.ts, make-admin.ts
tests/
```

Routes stay thin. They read the request, call a function in `app/server` and show the result.

### Data model

```mermaid
erDiagram
    users ||--o{ sessions : has
    users ||--o{ bookings : makes
    users ||--o{ wishlists : saves
    trips ||--|{ itinerary_days : "is planned as"
    trips ||--o{ departures : "runs on"
    trips ||--o{ wishlists : "saved in"
    departures ||--o{ bookings : holds
    bookings ||--|{ booking_events : records
    bookings ||--o| reviews : earns
```

### Rules worth knowing

- **No overselling.** Seats are taken by one conditional `UPDATE` inside the booking's transaction, and a database constraint backs it up.
- **Prices come from the database** and are copied onto the booking, so later price changes never alter it.
- **Bookings move one way:** pending, confirmed, completed, or cancelled. Cancelling returns the seats once. Every step is recorded with who did it.
- **Trips with bookings can't be deleted,** only archived.
- **Sessions:** passwords are hashed with scrypt. The cookie is httpOnly and only its hash is stored. Suspending someone signs them out at once.
- **Admin access** is checked by middleware on the admin layout, so new admin pages are protected by default.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build`, `npm start` | Production build, then serve it |
| `npm test` | Tests |
| `npm run typecheck` | Type check |
| `npm run db:seed` | Demo data. Does nothing if trips exist; add `-- --reset` to erase and start again |
| `npm run db:generate` | New migration after editing `app/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run admin -- you@example.com` | Give a registered account admin access |

## Settings

Copy `.env.example` to `.env.local`. Both settings are optional.

| Variable | Effect |
| --- | --- |
| `DATABASE_URL` | Uses that PostgreSQL server instead of the built-in database |
| `GEMINI_API_KEY` | Turns on AI. Without it, suggestions use built-in matching and the trip planner is off |

## Deploy

1. Create a PostgreSQL database (Neon and Supabase have free plans) and set `DATABASE_URL`.
2. Run `npm run db:migrate`.
3. Deploy with the `Dockerfile`, or run `npm run build` and `npm start` on any Node host. Use HTTPS: the sign-in cookie needs it.
4. Register on the site, then run `npm run admin -- your@email` to become the first admin.

To run the container without a database server, mount a volume at `/app/.data`.

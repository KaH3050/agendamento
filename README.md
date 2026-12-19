# Agendamento

[![CI and deploy](https://github.com/KaH3050/agendamento/actions/workflows/ci.yml/badge.svg)](https://github.com/KaH3050/agendamento/actions/workflows/ci.yml)

Online booking for small businesses: customers pick a service, a professional
and a free time, and the owner runs the day from a panel.

**Live demo: [agenda-kaique.web.app](https://agenda-kaique.web.app)** (interface in
Brazilian Portuguese)

![Home page with a search box and two businesses, each with its next free time](docs/images/home.webp)

> A portfolio project, not a product in use: the businesses, people and numbers are
> fictional, and the photos are AI-generated.

## Try it

| To see                     | Open                                                                 | Then                                                  |
| -------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------- |
| A booking, start to finish | [Barbearia Exemplo](https://agenda-kaique.web.app/barbearia-exemplo) | Pick a service and a time. No account needed          |
| The owner's panel          | [Painel do dono](https://agenda-kaique.web.app/painel/entrar)        | Click one of the demo accounts shown, then **Entrar** |
| A customer's own bookings  | [Entrar](https://agenda-kaique.web.app/conta/entrar)                 | The same, with the demo customer                      |

Please use made-up details. Change anything you like: the demo goes back to its
first state every night.

## What it does

**For customers**

- Free times worked out from opening hours, breaks, days off, how long the
  service takes and what is already booked
- A choice of professional, or whoever is free first
- A private link to see or cancel the booking, without an account, and a calendar
  file to download
- An optional account, with a photo and the list of bookings

![Choosing a barber: short biography and next free times on the left, photo on the right](docs/images/booking.webp)

**For owners**

- The day on a timeline, one row per professional, with the free gaps visible
- Revenue against a monthly goal, attendance and no-shows
- Day and week views, quick booking, rescheduling and cancelling
- Customers, services and prices, team, opening hours and booking rules

![Owner's panel: today's timeline for two barbers, month totals and a revenue chart against the goal](docs/images/owner-home.webp)

**On a phone.** Each business has its own colours, type and logo.

<p>
  <img src="docs/images/phone-business.webp" alt="Clinic page on a phone, in its own green look" width="250">
  <img src="docs/images/phone-times.webp" alt="Choosing a day and time on a phone" width="250">
  <img src="docs/images/phone-owner.webp" alt="The owner's day on a phone, as a vertical timeline" width="250">
</p>

## Decisions worth a look

- **The database prevents double bookings.** Two people can press "confirm" at the
  same instant. Checking in the browser cannot settle that, so an
  [exclusion constraint](supabase/migrations/20261215120000_schema.sql) in
  PostgreSQL refuses any overlap for the same professional.
- **Permissions live in the database too.** There is no server of my own between the
  browser and Supabase, so Row Level Security decides who reads what, and
  [tests](supabase/tests/permissions.test.ts) try to break it.
- **Notes to the business are kept apart.** They may hold health details, so they
  sit in their own table that only the owner can read, and are deleted when the
  booking is cancelled.
- **One interface, two back ends.** The app talks to an
  [`Api`](src/data/types.ts) type, implemented by Supabase and by an in-memory
  mock. The project runs without any account, and the browser tests are repeatable.
- **Nothing goes live unless every test passes,** and the deploy needs no stored
  password or key.

## Stack

| Part     | Tools                                                            |
| -------- | ---------------------------------------------------------------- |
| App      | React 19, TypeScript, React Router, Vite, plain CSS              |
| Back end | Supabase: PostgreSQL, Row Level Security, Auth, Storage, pg_cron |
| Tests    | Vitest, Testing Library, PGlite, Playwright, axe                 |
| Delivery | GitHub Actions, Firebase Hosting, OpenID Connect                 |
| Quality  | oxlint, Prettier                                                 |

## Getting started

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

Without a `.env` file the app runs on in-memory demo data (`npm run dev:demo`
does so even with one). To use Supabase, copy
`.env.example` to `.env` and fill in the project's address and publishable key.

The "forgot my password" link comes back to `/nova-senha`, so the app's address
must be listed under **Authentication → URL Configuration → Redirect URLs** in
the Supabase dashboard (for example `http://localhost:5173/**`).

### Demo data

`supabase/seed.sql` creates two fictional businesses, and `private.reset_demo()`
(a migration) fills them: services, team, hours and about four months of
bookings. The demo accounts are public, so on the live demo the same function
runs every night and undoes whatever visitors changed. That schedule is turned
on by hand with `supabase/schedule-demo-reset.sql`, because it deletes bookings.

## Permission tests

`supabase/tests` applies every migration to a Postgres that runs inside the test
process (no Docker, no network) and then acts as a visitor, two owners and two
customers. The tests check what each one can reach and, above all, what they
cannot: another business's bookings, someone else's notes, the owner role.
`supabase-stub.sql` stands in for the parts of Supabase the migrations use,
including its open default privileges, so a forgotten `revoke` fails a test.

## End-to-end tests

`e2e` drives a real browser, at desktop and phone size, through the production
build: a customer books, the owner sees it, marks who came, cancels. It also
checks every page with axe and that none scrolls sideways. The build runs in
demo mode, with data in memory and a fixed clock, so the tests are repeatable
and a test fails if the page contacts any other server.

```bash
npx playwright install chromium   # only the first time
npm run test:e2e
npx playwright test --ui          # watch and replay each step
```

## Deploy

The site is static files on Firebase Hosting, and the browser talks to Supabase
directly. When the checks and the browser tests pass, GitHub Actions publishes
`main` to the live address and each pull request to a temporary one.

No key is stored: GitHub identifies itself to Google with a short-lived token
(OpenID Connect), accepted only from this repository.
`scripts/setup-firebase-deploy.sh` sets that up, once.

The deploy reads these variables, under **Settings → Secrets and variables →
Actions**, and is skipped while `FIREBASE_PROJECT_ID` is not set. None is secret:
`FIREBASE_PROJECT_ID`, `FIREBASE_WORKLOAD_PROVIDER`, `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY`.

`firebase.json` also sets the content security policy. The browser tests run
with the same headers.

## Scripts

| Script                 | What it does                         |
| ---------------------- | ------------------------------------ |
| `npm run dev`          | Start the dev server                 |
| `npm run dev:demo`     | Start it on the in-memory demo data  |
| `npm run build`        | Type-check and build for production  |
| `npm test`             | Run the tests once                   |
| `npm run test:db`      | Run only the permission tests        |
| `npm run test:e2e`     | Run the browser tests                |
| `npm run test:watch`   | Run the tests in watch mode          |
| `npm run lint`         | Lint the code with oxlint            |
| `npm run typecheck`    | Type-check without building          |
| `npm run format`       | Format all files with Prettier       |
| `npm run format:check` | Check formatting without changing it |

## Known limits

- Anyone can book without an account, which is the point, but there is no rate
  limit yet. A real launch would need one.
- It sends no booking confirmations or reminders by e-mail or WhatsApp.
- Adding a new business is done in the database, not in the app.

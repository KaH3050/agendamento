# Agendamento

Online booking system for small businesses (barbershops, salons, clinics, studios).

> Work in progress. This is a portfolio project.

## Stack

- React + TypeScript + Vite
- Supabase (Auth, PostgreSQL, Row Level Security, Storage)
- Vitest + Testing Library (unit and component tests)
- PGlite (permission tests against a real Postgres, in process)
- Playwright + axe (end-to-end and accessibility tests)
- GitHub Actions (every check on each push and pull request, then the deploy)
- Firebase Hosting (the live site)
- oxlint + Prettier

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

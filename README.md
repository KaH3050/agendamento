# Agendamento

Online booking system for small businesses (barbershops, salons, clinics, studios).

> Work in progress. This is a portfolio project.

## Stack

- React + TypeScript + Vite
- Supabase (Auth, PostgreSQL, Row Level Security), coming soon
- Vitest + Testing Library (unit and component tests)
- Playwright (end-to-end tests), coming soon
- oxlint + Prettier

## Getting started

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

## Scripts

| Script                 | What it does                         |
| ---------------------- | ------------------------------------ |
| `npm run dev`          | Start the dev server                 |
| `npm run build`        | Type-check and build for production  |
| `npm test`             | Run the tests once                   |
| `npm run test:watch`   | Run the tests in watch mode          |
| `npm run lint`         | Lint the code with oxlint            |
| `npm run typecheck`    | Type-check without building          |
| `npm run format`       | Format all files with Prettier       |
| `npm run format:check` | Check formatting without changing it |

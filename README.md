# HCMUT Planner

Plan a semester around fewer trips to campus. Add the sections you are considering, compare up to three conflict-free timetables, and save a plan for each semester.

[Open HCMUT Planner](https://planner.brainstorm-challenge.id.vn/) · [User guide](https://planner.brainstorm-challenge.id.vn/huong-dan) · [Official course registration website](https://mybk.hcmut.edu.vn/dkmh/dangKyMonHocForm.action)

HCMUT Planner is an independent planning tool. It does not register you for courses, reserve seats, or verify your registration status. Complete registration on the official website.

## What you can do

- **Import or enter sections manually.** Search for a course on the official course registration website, copy the results page, then paste it into HCMUT Planner. Review the course and filter its sections by campus or language before adding them. Each course can have up to 100 section choices.
- **Plan around full sections.** Seat counts come from your last import and are not live. Enable **Include full sections** to select all matching full sections at once, then deselect any you do not want. The timetable planner can exclude full sections or include them for a backup plan.
- **Compare timetables.** Lock the sections you want to keep, generate suggestions, or build a timetable by hand. Suggestions pick one section per course, avoid time conflicts, and rank by the number of days on campus. If the search limit is reached, the results are the best found so far, not a guarantee of a global optimum.
- **Keep plans by semester.** Save a timetable as a snapshot and revisit it after editing your course list. Sign in with email or Google where configured. Vietnamese and light mode are the defaults; you can switch to English or dark mode.

## How it works

Cloudflare Workers serves the **React, Vite, Tailwind CSS, and TypeScript** frontend and the **Express** API on the same domain. In local development, Vite proxies `/api` to Express running on Node.js. Supabase provides authentication and PostgreSQL; the API passes the user's token to the Data API so database row-level security applies.

The browser parses the pasted page and sends only the course and section data you confirm. Timetable suggestions run in a browser Web Worker, not on the API server.

| Path | Responsibility |
| --- | --- |
| `apps/web/` | UI, import parser, and browser scheduler worker |
| `apps/api/` | Express API and Cloudflare Worker entry point |
| `packages/shared/` | Domain types, validation, and scheduling algorithm |
| `supabase/` | Local stack configuration and PostgreSQL migrations |
| `tests/` | Application, Worker, and database tests |

## Run locally

Use Node.js 22.12+ on the 22.x line, or Node.js 24.x, with npm.

**Try the UI without a database:**

```sh
npm ci
npm run dev:ui
```

Open <http://127.0.0.1:5173/?demo=1>. Demo data is in memory and resets on refresh. This mode is available only in development.

**Run the full stack:** Start Docker, then run the following from the repository root:

```sh
npm ci
npm run db:start
npm run setup:local
npm run dev
```

Open <http://127.0.0.1:5173>. Create an account, confirm the email using the [local inbox](http://127.0.0.1:54324), and create your first semester. The local database starts without sample accounts or timetables. See the [local setup guide](docs/local-development.md) for ports, environment variables, and the Worker preview.

## Tests and deployment

```sh
npm run check           # Tests, TypeScript checks, and builds
npm run test:worker     # Worker runtime with a mock upstream
npm run test:supabase   # Requires the local Supabase stack
```

GitHub Actions runs CI; it does not deploy to production. Releases are deployed separately to Cloudflare. Follow the [deployment guide](docs/deployment.md) and [Google OAuth setup](docs/google-oauth.md) to configure your own environment.

The public `/api/health` endpoint checks whether the Worker is responding. The authenticated `/api/ready` endpoint also checks Auth and Data API access. Rolling back a Worker version does not roll back Supabase data or migrations.

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines and [SECURITY.md](SECURITY.md) for security reporting.

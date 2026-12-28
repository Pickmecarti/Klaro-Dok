# Klaro, Dok!

**Leave the clinic ready.**

A prescription and check-up helper for senior patients, built by **Team Chacha — Nichole and Joshua**.

## About the app

Older patients and their families can find it difficult to read prescriptions,
keep track of doses, and remember appointments. Small text and complicated
menus can make that harder.

Klaro, Dok! is a senior-friendly mobile web app in English and Tagalog. It
helps patients review medicines, check-ups, and dose reminders in one simple
place. Patients can take or upload a prescription photo, review the extracted
details, and correct unclear parts. Unclear text is flagged rather than
guessed. A medicine enters the tracker only after the patient reviews it and
confirms it with a doctor.

The app also supports reading information aloud, marking doses as taken, and
keeping patient data in a private account. The goal is for a patient to leave
the clinic knowing what to take and when.

## How the demo works

1. **Open the dashboard** — The home page opens without sign-in and uses a
   fictional sample patient. Demo changes stay in a separate local browser
   store and never sync to a patient account.
2. **Scan** — Use the camera or upload a prescription photo in the public demo.
   Demo scans are limited to 3 per network address per hour. The photo is sent
   to Google's Gemini service for reading and is not retained by Klaro, Dok!.
3. **Review** — Check the extracted medicine details and correct anything
   unclear.
4. **Confirm** — Review the medicine with a doctor before saving it to the
   tracker.
5. **Remember** — See and hear dose details, mark a dose as taken, and review
   check-ups.

Patient sign-in and registration remain available at `/account` for private
patient records. The public demo can read scans too, but never exposes or
modifies those patient records.

## Prototype scope and safety

This is a prototype, not a medical device or a substitute for a doctor's
instructions. Prescription scans can be wrong and require an internet
connection. Always check the medicine, amount, and schedule with a healthcare
professional before following them.

- Dose reminders work only while the app is open.
- The sample prescription and family message are simulated; no real family
  message is sent.
- Prescription scan images are not retained.
- Prescription text reading uses Google's Gemini 2.5 Flash vision model.
  The image is sent to Google's online API for processing; the app does not
  retain the scan.
- Patient records sync to the signed-in patient's private Supabase account;
  pill photos are stored in a private bucket.
- Phone sign-in currently has no MFA. Phone numbers can be recycled, which
  creates an account-takeover risk. Use synthetic data for demos, not real
  patient information.

The prototype has not yet been validated with seniors. The next usability test
should be a mock clinic visit: can participants identify the medicine, amount,
and time, and where do they need help?

## Tools and technologies

- React, React Router, JavaScript/JSX, Vite, and Tailwind CSS
- Agent-Native Framework
- Supabase Phone Auth, PostgreSQL with Row-Level Security, Storage, and Realtime
- Drizzle ORM and the Vercel AI SDK with Google Gemini vision
- TypeScript tooling is included for checks, though the app source is currently
  JavaScript/JSX

## Internet and AI service costs

Klaro, Dok! is an online app. It needs an internet connection for live
prescription reading and for signed-in patient data sync. Configure
`GOOGLE_GENERATIVE_AI_API_KEY` on the server to enable Gemini reading; do not
put it in a `VITE_` variable or browser code. Google may provide free API
quotas, but availability and limits can change. If usage exceeds a free quota,
the provider may require billing or a paid plan. Supabase hosting, SMS
verification, and storage may also have separate plan or usage costs.

## Project layout

- `app/` — routes, patient experience, and UI components
- `actions/` — operations shared by the UI and the app's agent
- `server/` — server plugins and database client
- `drizzle/` — schema and migrations; start with
  [`drizzle/START_HERE.md`](./drizzle/START_HERE.md)
- `supabase/` — Supabase configuration and SQL migrations

## License

This repository is released under the MIT License. See [`LICENSE`](./LICENSE).
Third-party packages retain their own licenses.

## Getting started

### Install the prerequisites

- [Git](https://git-scm.com/downloads)
- [Node.js 22.22 or newer](https://nodejs.org/)
- Corepack and pnpm (Corepack is included with supported Node.js releases)
- A [Supabase project](https://supabase.com/dashboard) for sign-in and patient
  data

The Supabase CLI is already a project development dependency; you do not need
to install it globally.

### Clone and install

```bash
git clone https://github.com/Pickmecarti/KlaroDok2.git
cd KlaroDok2
corepack enable
pnpm install
```

### Configure Supabase

Copy `.env.example` to `.env.local`:

```powershell
# Windows PowerShell
Copy-Item .env.example .env.local
```

```bash
# macOS or Linux
cp .env.example .env.local
```

Set these browser configuration values in `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Use the publishable key only. **Never put a Supabase secret or service-role key
in a `VITE_` variable or commit it to Git.** Local `.env.local` files are
ignored by Git.

Phone sign-up also needs Phone Auth enabled in the Supabase Dashboard. For a
no-SMS demo, configure a fixed test phone number and code in Supabase Auth and
use that exact number in the app. For real phone numbers, configure an SMS
provider in Supabase. Never add provider credentials to this repository.

To enable live prescription photo reading, set `GOOGLE_GENERATIVE_AI_API_KEY`
and `BETTER_AUTH_SECRET` in the server environment. `BETTER_AUTH_SECRET` is
used to create a private network-address identifier for the scan limit; raw IP
addresses are not stored. Demo scans are limited to 3 per network address and
20 across the app per hour. Limits reset at the start of each hour. The reader
explicitly uses Gemini 2.5 Flash; the `AGENT_ENGINE` selection for other app
features does not change this reader. Provider quotas and billing requirements
can change.

### Apply the database migrations

The app's Agent-Native database is separate from Supabase. Apply its Drizzle
migrations locally with:

```bash
pnpm db:migrate
```

Production deployment must apply these migrations against its configured
`DATABASE_URL` (the `pnpm migrate:production` script does this).

Patient data and Supabase Auth use the separate Supabase project. Review the
files in `supabase/migrations/` first. The following commands link the CLI to
that project and apply those migrations there:

```bash
pnpm exec supabase login
pnpm exec supabase link --project-ref YOUR_PROJECT_REF
pnpm exec supabase db push --dry-run --remote
pnpm exec supabase db push --remote
```

The final command changes the linked hosted database. Confirm that the linked
project is the intended development/demo project before running it.

### Run the app

```bash
pnpm dev
```

Open the local URL printed by Vite. To check the project:

```bash
pnpm typecheck
pnpm test
pnpm build
```

### Deploying

For a production deployment, configure environment variables in the hosting
provider rather than committing them. The app needs `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` for its browser connection. The Agent-Native
server also needs a persistent PostgreSQL `DATABASE_URL` and a strong,
private `BETTER_AUTH_SECRET`. For Vercel's IPv4 network, use the Supabase
session pooler connection string for `DATABASE_URL`.

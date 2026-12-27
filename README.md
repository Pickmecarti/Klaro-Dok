# Klaro, Dok!

A senior-friendly phone app for a patient to review medicines, appointments,
and dose reminders. Patient data syncs privately through Supabase after
phone-authenticated sign-in; pill photos use private Supabase Storage.

## Develop locally

```bash
corepack enable
pnpm install
pnpm dev
```

Copy `.env.example` to `.env.local`, then set `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY`.
Hosted phone sign-up also needs a Supabase SMS provider configured in the
Dashboard. Production deployments need `DATABASE_URL` and
`BETTER_AUTH_SECRET` for the Agent-Native framework; use the Supabase session
pooler URL for Vercel's IPv4 network. Never put a Supabase secret key in
browser variables.

This app currently uses phone/password sign-in without MFA, at the user's
request. Supabase warns that phone numbers can be recycled and recommends MFA
to reduce the risk of account takeover. Add MFA before using this app for
high-sensitivity patient records.

The Supabase migrations are in `supabase/migrations/`. The private patient
state table is protected by owner-only RLS; the `todos` table is a public-read
connection test only.

## Project layout

- `app/`: routes and UI components
- `actions/`: operations shared by the UI and the app's agent
- `server/`: server plugins and the database client
- `drizzle/`: schema and migrations; start with `drizzle/START_HERE.md`

Framework docs: [agent-native.com/docs](https://agent-native.com/docs?utm_source=github&utm_medium=referral&utm_content=fusion-starter-readme).

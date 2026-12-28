# Visual Design Contract

`AGENTS.md` is the canonical statement of the blank-canvas rule — check
`app/routes/_index.tsx` and `app/global.css`, preserve any real UI/brand
already there, and only treat the canvas as blank when those files still show
the starter's placeholder. This file does not restate that rule; it records
**this app's** visual direction. The fields below are the source of truth for
that direction: once filled in, read and preserve them on every build; while
they are still empty, the first substantial UI pass fills them in.

## Non-negotiable: impress by default

When this app is still a blank canvas, every app generated from this template
must look **spectacular on first load**, even when the build prompt gives no
design direction. "Looks like a clean, intentional product" is the floor, not
the goal. When no direction is supplied, you still commit to one — do not
default to safe gray SaaS:

- Commit to one concrete visual world (see the `frontend-design` skill and its
  `references/visual-direction.md`). Do not ship the neutral placeholder theme.
- Choose a product-fitting accent family and set it in the `app/global.css`
  tokens for **both** light and dark. Never leave the 0%-saturation default as
  the shipped palette.
- Establish a clear type hierarchy, a consistent spacing rhythm, and one
  signature detail (a considered empty state, a distinctive header, a crafted
  primary action) that makes the surface feel designed for its domain.
- Get focus, hover, empty, loading, and dark-mode states right — that polish is
  the difference between an AI demo and a product.

Pick a direction and execute it fully; never average toward generic SaaS. Once
a direction is established and recorded below, preserve and extend it rather
than starting over unless otherwise directed to.

## Fill in before building the first surface

Once the fields below are filled in, they describe this app's established
visual direction — read and preserve them on every subsequent build; do not
re-derive a new direction. The first UI pass must fill these fields in as
part of that build, not leave them as an empty template.

- Product mode: operate
- Audience and cadence: Older adults managing one patient's daily medicines, appointments, and dose reminders on a phone.
- Visual world: Calm Clinic Companion — warm, steady, and easy to trust.
- Palette family + neutral undertone: Deep teal on warm off-white, with a sunny yellow highlight; one light theme.
- Type treatment: DM Sans for clear controls and DM Serif Display for calm, human headings.
- Composition: Narrow single-column phone canvas with large bottom navigation and one clear next action.
- Shape language: Soft, generous rounded corners and large touch targets; no dense dashboards.
- Anti-references: Generic SaaS account portal, tiny controls, public health records, surprise cloud sync, and decorative gradients.

## Patient account and cloud sync

- Keep the existing phone-first form and add one focused SMS-code verification state; do not turn sign-in into a multi-step shell.
- Explain sync failure in plain language and keep the local copy. Resolve conflicting cross-device edits by asking which copy to keep.
- Store health records only in the signed-in patient's private row. Pill/package photos use a private bucket and per-patient paths.
- Empty: show the existing account form or an empty patient state, not a feature dashboard.
- Pending: keep the current form visible and label the action as waiting for verification or save.
- Narrow: retain full-width controls and the existing 44px-plus touch targets.
- Error/offline: keep local records, identify whether cloud sync is pending, and never imply a failed upload succeeded.

## Public demo

- Route map: `/` opens the sample dashboard; `/account` keeps patient sign-in and registration; the existing medicine, appointment, and scan routes show either the demo state or the signed-in patient's state.
- The demo uses fictional sample records in its own local-storage key. It never reads, writes, or syncs patient account state.
- Demo users can explore local appointment and reminder interactions and the sample prescription review. Real prescription photo reading and pill-photo storage require patient sign-in.
- Empty and reset: restore the sample data; pending/error: show the existing inline feedback; offline: keep local demo changes on this device only.
- Narrow screens retain the existing phone-sized, single-column layout and bottom navigation.

### Decision log

The user explicitly chose phone/password sign-in without MFA after being warned about phone-number recycling; cloud sync for patient data; private pill-photo storage; and cross-device updates. Supabase recommends MFA to reduce the risk from recycled numbers, so do not present this as strong account protection; revisit before using high-sensitivity records. Options considered: retain the bespoke phone-cookie backend (least change, but duplicates auth and uses a separate database), migrate to email links (less SMS setup but changes the established phone UX), or use Supabase phone/password with one SMS verification state (chosen to preserve the app's familiar login while using owner-scoped Supabase data). The first option was rejected because it leaves a second account system; the second was rejected because it changes the requested sign-in method. The app's current account form is the nearest shipped interaction and supplies the registration/profile fields to preserve.

For demos, the user chose direct access to a sample dashboard without exposing real patient records. The public demo is deliberately isolated from patient state; real prescription photo reading remains behind patient sign-in to avoid exposing a billable AI endpoint to anonymous traffic.

## Agent-Native is structural, not visual

This shell already meets the Agent-Native contract: data in SQL, actions as the
single source of truth, application state for navigation/selection, and
real-time sync. **Chat and the agent rail are opt-in, not default.** Build the
product UI first. Add an `AgentSidebar`, a full-page chat route, or
`sendToAgentChat` handoffs only when the user asks for agent interaction — and
when you do, follow `agent-native-toolkit` and `frontend-design` → Agent
Surface And Page Boundaries so the surfaces are wired correctly.

## Guardrails

- Keep semantic token names and shared component seams intact; express the
  direction through token _values_, type, spacing, and composition — not by
  forking the design system.
- Density comes from data, not prose. Subtract explanatory chrome; never
  subtract the visual craft that makes the app impressive.
- Compare against real products in the chosen mode, not against the starter.
- Style with Tailwind utilities on the elements themselves. The preview reloads
  on every file write, so markup that depends on classes you haven't written
  yet renders unstyled mid-build. If a surface genuinely needs custom CSS in
  `app/global.css`, write it before, or in the same step as, the markup that
  uses it.

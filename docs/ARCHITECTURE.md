# Архитектура SHARKY

## Слои

- `src/app/` — Next.js routes, pages and server API, including `/api/konor/coach`.
- `src/components/` — mobile UI: `PlayPage`, `MttTrainer`, table, charts, profile and KONOR panels.
- `src/lib/` — deterministic game, opponent, training, localization and math services.
- `src/data/` — typed static strategy/training data.
- `public/` — static packs and portraits served by the app.
- `solver-service/` — optional Rust solver service; it is not required by the fallback runtime.
- `supabase/` — migrations and local database helpers; production migration is a separate approved operation.
- `scripts/` — audits, generators, simulations, localization and Cloudflare checks.

## Runtime flow

The Play page selects a mode and loads a persisted profile. `MttTrainer` asks the deterministic game engine for the current legal state, derives priced actions from the EV integration, records the decision, then advances the hand. KONOR receives a compact, sanitized context and uses Groq when server quota/authentication are available; otherwise the localized algorithmic coach explains only known facts.

The Preflop mode never treats chart-only frequencies as numeric EV. It uses the exact Full Hand archive when the cards, seat, table size and action history match. The original 10,000 pack remains a separate source and is not silently relabeled as EV.

## Persistence and deployment

User progress and unseen-situation sets are persisted locally and, where configured, in Supabase with user isolation. Cloudflare is the production host; OpenNext builds the Next.js application into the `sharky-mini-app` Worker. See `docs/DEPLOYMENT.md`.

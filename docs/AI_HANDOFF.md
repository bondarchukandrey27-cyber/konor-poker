# AI handoff: SHARKY V3

## Repository and ref

- GitHub: https://github.com/bondarchukandrey27-cyber/konor-poker
- Candidate product remote: `konor` (the `origin` remote points to the unrelated upstream `jensbaagaard/poker-practice`). Verify remote before pushing.
- Base branch: `main`; current working branch at handoff: `codex/sharky-v3-handoff-20261212`.
- Base commit before handoff: `30d686f`; the latest published runtime recorded in the report is Cloudflare Version ID `282e2295-8dc5-4c55-9f53-49e682adfdf9`, based on `e0cd957`.

## Structure and commands

Read `docs/ARCHITECTURE.md`, `docs/CODE_MAP.md`, `docs/MATH_ENGINE.md` and `docs/DEPLOYMENT.md`. Install with `npm ci`; run `npm run typecheck`, `npm test -- --run`, `npm run check`, `npm run build`, and the audit scripts from `package.json`. For Windows OpenNext create a writable temp folder and run `npm run cf:build`; deploy only after explicit release approval.

## Engine, math, KONOR and UI

Game engine: `src/lib/mttHandSim.ts`; Full Hands/EV archive: `src/lib/mttFullHands.ts`; preflop math: `src/lib/mttPreflopEv.ts`, `src/lib/preflopApproxEv.ts`; postflop fallback: `src/lib/mttPostflopFallback.ts`; opponents/ranges: `src/lib/intelligentOpponents.ts`, `src/lib/adaptiveRanges.ts`; KONOR route/fallback: `src/app/api/konor/coach/route.ts`, `src/lib/konorFallback.ts`; UI: `src/components/PlayPage.tsx`, `src/components/MttTrainer.tsx`, `src/components/TableDiagram.tsx`; assets: `public/`, especially `public/mtt-full-hands/` and `public/mtt-preflop-v1/`.

Training data: 10,000 preflop rows plus 1,100 Full Hands. The 10,000 pack is structurally valid but chart-only in the last audit; 50 Full Hand preflop nodes have exact terminal EV.

## Services and environment names

Server-only names include `GROQ_API_KEY`, `GROQ_MODEL`, `KONOR_AI_ENABLED`, `KONOR_AI_PER_MINUTE`, `KONOR_AI_PER_DAY`, `KONOR_AI_GLOBAL_DAILY_LIMIT`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`, and related Cloudflare bindings. Values must never enter Git, client bundles or logs. Supabase owns isolated user/profile/quota data and RLS; Groq is called only by the server route after auth and atomic quota approval.

## Safe change and release rules

Work on a dedicated `codex/` branch. Preserve mixed-strategy semantics and do not invent EV. Add deterministic tests for every engine change. Do not alter production Supabase, Telegram endpoints or Cloudflare without separate approval, verified tests and rollback version. Never force-push.

## Remaining work

The full 100-task V3 plan is not complete. Highest priority: EV archive expansion beyond 50 nodes, complete dynamic legal continuation tree, all multiway/side-pot transitions, production-quality 30 portraits and KONOR visual acceptance, full Telegram mobile E2E, and independent verification of the latest local exact-node filter. Secondary work includes adaptive training, events/boss progression, performance and GTOpen feasibility. See `docs/KNOWN_ISSUES.md` and `docs/ROADMAP.md`.

# SHARKY Integrated EV — checkpoint

## Scope

Branch `codex/sharky-integrated-ev` merges Math Engine V1 with ChatGPT PR #2. `main`, Production Cloudflare and Supabase were not changed.

## Implemented

- Added `opponentModelEv.ts`, a deterministic bounded Monte Carlo continuation model.
- The model accepts an explicit weighted opponent range, per-action fold probability and terminal payoffs. It samples legal unknown cards without replacement and reports EV, simulations, per-action 95% error bounds and assumptions.
- Results are explicitly `kind: model`; the module never labels them GTO or solver EV and never derives continuation EV from showdown equity alone.
- Added validation for duplicate/blocked cards, empty ranges, invalid probabilities and duplicate actions.
- Added deterministic tests for reproducibility, range privacy/legality and same-archetype profiles with different observed fold models.
- Existing PR #2 EV gate remains active: the training UI exposes only validated terminal preflop EV actions; chart frequencies are not treated as numeric EV.

## Current evidence

`node scripts/audit-preflop-v1.mjs` reports 1,100 indexed Full Hands, 1,100 preflop decisions, 50 exact terminal EV decisions and 1,050 without numeric preflop EV. The 10,000-situation preflop pack remains chart-only (`ev.status=unavailable`). Therefore no fabricated 100-situation numeric batch was added. The first 100 real pack entries can be queued, but only entries with an independently validated EV source may be shown to a player.

Postflop archive coverage remains 1,306 flop, 638 turn and 435 river decisions, all sourced from the existing archive contract.

## Limitations / next checkpoint

1. A complete 100-node preflop numerical batch requires a solver or an approved model input (pot, action costs, opponent range and continuation payoffs) for each node. The current chart-only pack does not contain those inputs.
2. The new opponent-aware model is an offline/test integration module. It is intentionally not wired into the player UI until each situation has complete, reviewed model inputs.
3. GTOpen convergence must be measured on a runner with the solver build available; this branch does not claim convergence from a smoke run.

## Verification

- `npx vitest run src/lib/opponentModelEv.test.ts` — 3 passed.
- `npm run typecheck` — passed.
- No secrets, production migrations, Cloudflare deploys or main-branch changes were performed.

The integration branch also adds a bounded GitHub Actions experiment that runs the same minimal GTOpen spot at 1, 2 and 4 iterations, checks the EV conservation invariant for every run, and uploads `convergence.csv`. This is an evidence collector; it does not assert convergence without inspecting the measured deltas.

KONOR's server route now accepts sanitized `evErrorBound`, `evMethod`, `evSimulations` and `evAlternatives` context fields, so explanations can cite model provenance and uncertainty without allowing arbitrary nested data into the prompt. Numeric values are passed only when finite; unsupported values are discarded.

`node scripts/audit-integrated-preflop-batch.mjs 100` now provides a reproducible evidence report for the first 100 real pack entries. Current result: 100 returned, 0 exact, 0 model, 100 unavailable. The script intentionally does not manufacture EV and is used as the gate before any batch is exposed to training.

`npm run math:v1:opponent-model` runs a bounded control benchmark for all 30 virtual opponents. It uses the existing observable action-weight model, a fixed weighted range and explicit educational terminal payoffs; output is labelled Model EV and includes a per-opponent error bound. It is a benchmark, not a solver import.

`npm run math:v1:verified-catalog` selects archived decisions with validated provenance. Default (`100`) returns 50 exact terminal preflop and 50 exact solver postflop decisions; `node scripts/build-verified-ev-catalog.mjs --limit=1000` returns 50 preflop and 950 postflop. It excludes the chart-only 10,000-pack and reports the split without modifying source data.

The test trainer already consumes the validated subset through `pickUnseenMttFullHandPreflopEvNode` and `resolvePricedPreflopEv`; unpriced chart-only branches are rejected before player actions are exposed.

The same cataloger with `--limit=5000` currently finds 2,429 validated decisions available in the archive (50 preflop and 2,379 postflop). It does not pad the target with chart-only or synthetic rows.

The legacy synthetic push/fold generator and its 1,000/5,000-row Model EV packages are retained only as rejected controls. They are not GTO/ICM results, are not part of the main training pack, and must not be counted as exact EV coverage. The earlier 5,000-row package is explicitly excluded from user-facing training because its assumptions did not preserve the real decision pot and opponent contribution.

The corrected `npm run math:v1:synthetic-push-fold` path now uses `terminalMttPreflopEv` and the verified 169×169 equity matrix against actual archived all-in states. The current run produces `public/terminal-bb-v2.json` with 2,704 unique terminal rows, 1,613 positive Call EV rows, exact payoff fields, uncalled returns and rounding bounds. `validateTerminalBbV2Batch` is the only accepted loader for this catalog; it is separate from continuation/GTO data and is not silently mixed into the 10,000 chart-only pack.

Local Next production builds are currently blocked by Windows `EPERM` when creating both `.next` and an alternate `NEXT_DIST_DIR`. This is an environment/workspace permission issue; the diagnostic `distDir` override is committed, and no generated build output was treated as valid.

The old `public/synthetic-push-fold-v1-5000.json` remains an archival/rejected artifact for audit history. It is intentionally not loaded by the production training path.

`pickUnseenSyntheticPushFold` provides the test trainer integration point: it consumes a persisted set of IDs, returns the next priced situation, and returns `null` after exhaustion rather than repeating silently.

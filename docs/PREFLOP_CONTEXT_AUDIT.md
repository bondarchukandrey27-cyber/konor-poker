# Preflop source context audit — unblock numerical EV

Base: dba6b75c55d4e7d9bcae6cb0d6c2fdd8c7450291

The original 10,000 chart-only records are preserved. Uniqueness is not evidence of a legal playable context. The original generator iterates every chart over [6, 8, 9] without filtering chart.players or table positions.

Run `node scripts/audit-preflop-playable-context.mjs` for the summary, or add `--details` for eligible IDs and explicit rejection reasons. No source file is written.

Verified by executing the audit function against the actual five GTO range files and source pack from GitHub:
- total: 10000
- context eligible: 5702
- context rejected: 4298
- reasons (overlapping): {"invalid-table-position":2651,"chart-table-mismatch":4298}

Eligibility is not proof of a valid deal, solver coverage, or numeric EV.

Next: generate a separate reviewed training index with correct table size and exact chart reference. Derive pot, action costs, stacks and action history from a reproducible legal MttHandState, using dealPreflopTrainingSituation (or a deterministic legal targeted builder). Reconstruct chart-conditioned ranges with mttRangeForSeat; remove known blockers only. No hidden opponent cards. For genuine terminal heads-up all-in decisions, use existing terminalMttPreflopEv; expand with newly generated unique terminal nodes if the pack lacks sufficient candidates. Keep these distinct from original source IDs unless the original spot exactly matches. For nonterminal decisions implement a fully specified legal continuation policy with action-dependent opponent responses and payout accounting; do not use arbitrary terminal payoffs as continuation EV. Only expose a node after complete pricing and validation of reachable branches. Report how many original source IDs are successfully matched, and how many new training nodes were generated.

This change adds a read-only audit and regression tests only. Full Vitest and builds not run here; no release or data mutation.

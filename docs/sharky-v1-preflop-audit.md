# SHARKY V1 preflop audit

## Baseline

- Active index: 1,100 Full Hands / 1,100 preflop decisions.
- The repository also contains 302 non-indexed JSON files in the pack directory; these are generated/backup artifacts and are not active training situations.
- Existing MTT chart sets: GTO/PTO for 5, 10, 20, 40 and 100 BB.
- Existing `RangeGrid` already renders the 169 starting-hand classes and mixed raise/call/fold frequencies.
- Existing preflop EV is deliberately limited to terminal heads-up all-in decisions. The current audit found 50/1,100 (4.55%) such decisions and 1,050 decisions without exact EV.

## Mathematical boundary

The published equity matrix is an exact preflop hand-class showdown table, but it is not a complete game-theoretic solution. It can support a terminal call/fold calculation when the opponent is all-in and the range is known. It must not be used as a universal non-terminal EV model, and missing values must remain missing until a continuation model is available.

## Implemented foundation

`src/lib/preflopStrategy.ts` adds a reusable, versioned node-key and range snapshot layer. It:

- includes stack, table size, positions, ante/pot, action history, range type and model id in the key;
- caches equivalent 169-cell snapshots;
- validates all cells, frequencies, sums and unknown hand labels;
- reports unavailable data instead of silently normalising or inventing values;
- is independent of the existing postflop engine.

`scripts/audit-preflop-v1.mjs` provides a reproducible baseline audit. Run it with:

```bash
npm run audit:preflop-v1
```

## Not claimed as complete

The target of 5,000 mathematically verified situations is not reached by this change. Generating additional situations is safe only after the continuation EV model, checkpointed generator and independent validation are specified; duplicating or relabelling existing hands would violate the quality requirements.

The 13x13 chart UI is already present and now has a canonical data/cache layer ready for dynamic node metadata. A full chart-side EV panel should consume only snapshots with verified EV provenance.

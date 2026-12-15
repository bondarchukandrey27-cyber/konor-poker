# Independent action identity audit (2026-12-15)

Base: `90ab4f10d6d47876e0643dccee786df92d7a74cd` on `codex/sharky-complete-ev`. This is a narrow read/write review of published engine code, not the unpublished MttTrainer integration.

## Reproduced defect
A legal short all-in to 5 BB over 4 BB (minimum full raise 4 BB) was accepted with a forged `fullRaise: true`. The original implementation changed lastFullRaise from 4 to 1 and reopened raises for players who had already acted. The same matching code ignored a mismatched call amount. The continuation EV coverage guard ignored call amount, aggressive contribution and full-raise metadata, and could accept NaN targets or negative standard errors.

## Patch
Compare the complete betting action contract at the execution and pricing boundaries. Reject custom sizing from folded/all-in/empty seats. Regression cases cover correct calls, a genuine short shove, forged metadata, and invalid coverage. No changes to EV formulas, UI, dependencies, main or deployment.

## Scope
Full repository TypeScript/Vitest/build must still be run by Codex/CI. The actual published source was exercised in isolated JavaScript with its type syntax removed; this is not a substitute for the full test suite. Other betting edge cases and unpublished unified/preflop worker code are outside this patch.

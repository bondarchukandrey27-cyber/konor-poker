# Math Engine → UI handoff

## Verified terminal training

Use `loadVerifiedTerminalTraining()` from `src/lib/verifiedTerminalTraining.ts`.
It validates `public/terminal-bb-v2.json`, returns exact Call/Fold alternatives,
and uses `terminalTrainingKey()` for persisted no-repeat selection.

Before displaying a spot, call `terminalTrainingDecision(row, selectedAction)`.
The returned object contains only engine-provided values: selected EV, best EV,
gap, error bound, uncertainty and provenance. Pass it to
`terminalCoachFeedback()` for localized KONOR text.

## Do not infer frequencies

The terminal catalog contains exact payoff EV, not strategy frequencies. Do not
map positive Call EV to a frequency of 1 or negative Call EV to 0. The legacy
`MttTerminalEv` contract requires frequencies and is therefore not a valid
adapter for this catalog until independently verified frequencies are present.

## Existing safety gates

- `dealPreflopTrainingSituation()` refuses rows without exact/approximate EV
  provenance.
- `validateSolverStepEv()` refuses solver decisions missing numeric EV for any
  exposed action.
- `validateTerminalTrainingRows()` rejects duplicate keys, non-finite EV and
  missing provenance.

## Protected files

This math branch intentionally does not modify `MttTrainer.tsx`,
`mttFullHands.ts` or `mttPreflopEvGate.ts`. Integrate from the UI branch only
after coordination, preserving the gates above.

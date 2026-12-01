## Postflop Rust engine

The solver service uses the `engine` crate from [ucsandman/postflop](https://github.com/ucsandman/postflop), pinned to commit `5fc7ee3d92b823b6c58e4f58cbee7d50d5e9e6de`.

The engine is MIT licensed. Copyright 2026 Wes Sander. The license text is available in the upstream repository's `LICENSE` file.

## Preflop terminal equity data

`data/equity/georgelipoker-preflop-equity.json` and its identical public copy are
from https://georgelipoker.com/data/preflop-equity.json, downloaded 2026-11-29.
Credit: George Li, georgelipoker.com. License: CC BY 4.0
(https://creativecommons.org/licenses/by/4.0/). The source table is unchanged.
SHARKY derives range-weighted terminal call/fold chip EV from that table;
these derived values are not a preflop Nash solution or a replacement for its
existing GTO/PTO charts. Rounding error is stored with each result.

The table was independently checked using the project's MIT-licensed Rust
engine by exhaustive enumeration of AA/KK, AKs/QQ, AKs/AKo and 22/AA.
The included checker can be run with:
`cargo run --release --manifest-path solver-service/Cargo.toml --bin check_preflop_equity`.

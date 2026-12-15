# SHARKY AI developer instructions

## Repository and safety

- Product: Telegram Mini App SHARKY with the KONOR coach.
- Confirm the repository, branch and base SHA before editing. Work on a dedicated `codex/` branch; never push directly to `main` or a production branch.
- Never commit `.env*`, tokens, Telegram secrets, Supabase service keys, backups, user data or generated archives.
- Do not apply Supabase migrations or publish Cloudflare changes without explicit release approval for the reviewed commit.
- Preserve Ukrainian and English UI localization, user progress, the 10,000-situation source pack and the 50-node exact EV archive.

## Quality gates

Run, when applicable:

```powershell
npm ci
npm run typecheck
npm test -- --run
npm run audit:localization
npm run audit:preflop-pack
npm run audit:mtt-ev
npm run verify:next-build
```

On Windows/OpenNext use a writable temporary directory before `npm run cf:build` or `npm run cf:deploy` to avoid Node 26 temporary-directory errors. Treat chart frequency as distinct from numeric EV. A non-zero mixed-strategy action is not automatically an error.

## Poker and AI guardrails

- Keep legal-action checks, chip/pot conservation, side pots and multiway payout deterministic.
- Do not expose an action as EV-priced unless its numeric provenance and model are available.
- KONOR explains supplied math; it must not invent EV, ranges, hidden opponent cards or statistics.
- Keep Telegram authentication, Supabase RLS/RPC quota checks and Groq secrets server-side.

## Release

Use the documented Cloudflare procedure in `docs/DEPLOYMENT.md`. Verify the exact commit, tests, rollback version and public URL before any approved release.

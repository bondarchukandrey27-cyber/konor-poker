# SHARKY deployment

## Production URL

The single production address is:

`https://sharky-mini-app.bondarchukandrey27.workers.dev/play`

The existing Netlify site is retained only as a rollback reference. Do not use it in Telegram, documentation, or new code.

## Required release sequence

1. Check the branch and working tree. Do not stage unrelated untracked files.
2. Run `npm run check`.
3. Run `npm run cf:build`.
4. Verify the Cloudflare bundle with `npm run verify:cf`.
5. Commit the tested source. The build stamp is generated from this commit.
6. Deploy with `npx wrangler deploy`.
7. Run `npm run smoke:http -- https://sharky-mini-app.bondarchukandrey27.workers.dev`.
8. Verify `/mtt-preflop-v1/index.json` still reports 10,000 situations.
9. Deploy the Telegram Worker only when its configuration changed:
   `npx wrangler deploy --config bot-konor/wrangler.toml`.

## Secrets

Keep Groq, Telegram, and Supabase secrets in Cloudflare Worker secrets. Never place them in Git, frontend code, or logs. If Supabase quota RPC is unavailable, KONOR must remain on the algorithmic fallback.

## Rollback

Cloudflare keeps previous Worker versions. Before a release, record the current version ID. If smoke tests fail, use the Cloudflare dashboard or Wrangler deployment rollback to restore the previous version. Keep Netlify untouched until the Cloudflare release has been verified in Telegram.

## Telegram settings

The Telegram Worker uses the same permanent URL above for `/start`, `/app`, and its menu button. BotFather must also point Main Mini App and Menu Button to that exact URL. Existing Telegram messages cannot be rewritten; send `/start` again after a URL change.

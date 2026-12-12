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

## KONOR quota migration (explicit approval required)

The server calls `public.consume_konor_ai_quota` with the Supabase service role. The follow-up migration `supabase/migrations/202612070002_konor_ai_usage_service_role.sql` grants EXECUTE only to `service_role`; it must not be applied automatically by a deploy. Before applying it, create a database backup and obtain explicit owner approval. After applying, verify the RPC with a synthetic user ID and confirm that `PUBLIC` and `authenticated` still have no EXECUTE permission. If the RPC returns `42501` or the database is unavailable, do not call Groq: keep the algorithmic fallback active.

## Rollback

Cloudflare keeps previous Worker versions. Before a release, record the current version ID. If smoke tests fail, use the Cloudflare dashboard or Wrangler deployment rollback to restore the previous version. Keep Netlify untouched until the Cloudflare release has been verified in Telegram.

## Telegram settings

The Telegram Worker uses the same permanent URL above for `/start`, `/app`, and its menu button. BotFather must also point Main Mini App and Menu Button to that exact URL. Existing Telegram messages cannot be rewritten; send `/start` again after a URL change.
# Обязательные правила передачи

Перед публикацией проверь точный Git SHA и убедись, что рабочая ветка не является `main`/production. Production-хостинг — Cloudflare Worker `sharky-mini-app`; постоянный URL: `https://sharky-mini-app.bondarchukandrey27.workers.dev/play`. Netlify не используется для новых выпусков.

Не коммить `.env.local`, `.dev.vars`, токены, дампы Supabase, пользовательские данные и большие локальные архивы. Перед deploy должны пройти typecheck, тесты, localization/preflop audits и проверка сборки. Для Windows/OpenNext при ошибке временной директории задайте `TEMP` и `TMP` на writable `.open-next-tmp`, затем повторите `npm run cf:build`/`npm run cf:deploy`.

Каждый выпуск должен содержать rollback Cloudflare Version ID и проверку, что опубликованный build stamp соответствует reviewed commit. Изменения Supabase, Telegram Mini App URL и production secrets требуют отдельного подтверждения владельца.

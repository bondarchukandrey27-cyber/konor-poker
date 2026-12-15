# Roadmap

## P0 — следующая итерация (1–2 дня)

- Проверить и при необходимости выпустить `d50a36d` после чистого build/test/deploy.
- Добавить контрольные тесты для всех legal transitions, XP idempotency и mobile next-hand recovery.
- Подтвердить Cloudflare revision against exact Git SHA.

## P1 — 2–5 дней

- Расширить exact/approximate EV archive с provenance, моделями, погрешностями и кэшем.
- Закрыть динамические continuation branches и multiway side-pot edge cases.
- Провести полный mobile/Telegram E2E и художественную приёмку портретов/KONOR.

## P2 — 1–2 недели

- Улучшить adaptive training, opponent postflop policy, events/achievements/boss progression.
- Оптимизировать loading, static pack caching and memory on mobile.

## P3 — отдельно согласовать

- GTOpen integration: isolate solver service, define licensed/verified input source, cache deterministic nodes, expose provenance only after validation.
- Supabase/Groq production changes require a separate reviewed migration/release approval.

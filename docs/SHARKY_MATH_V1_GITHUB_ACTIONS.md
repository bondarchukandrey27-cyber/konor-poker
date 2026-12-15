# GitHub Actions для Math Engine V1

## Условия

Официальная документация GitHub указывает для стандартного `ubuntu-latest`
runner 4 vCPU, 16 GB RAM и 14 GB SSD. В публичном репозитории стандартные
GitHub-hosted runners предоставляются бесплатно; для приватного репозитория
действуют включённые минуты плана и текущие ограничения аккаунта.

Источники: [выбор runner](https://docs.github.com/en/actions/how-tos/write-workflows/choose-where-workflows-run/choose-the-runner-for-a-job),
[справочник runner-ов](https://docs.github.com/en/actions/reference/runners/github-hosted-runners),
[условия биллинга Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

## Контрольный workflow

`.github/workflows/math-engine-control.yml` запускается только для `push` и
`pull_request`, направленных в `codex/sharky-math-v1`, либо вручную через
`workflow_dispatch`. Он собирает локальный Rust solver-service, выполняет
воспроизводимые control-расчёты и `npm run check`, не подключаясь к Cloudflare,
Supabase, Groq или Production.

Oversized дерево с preflight около 10,033 MiB намеренно не включено: 16 GB —
это общий объём VM, а не гарантированный свободный резерв. Сначала нужен
отдельный ресурсный эксперимент с фактическим `free -h`, затем можно добавить
ограниченный solve только при достаточном запасе памяти.

Запуск: GitHub → Actions → **SHARKY Math Engine control** → **Run workflow**
на ветке `codex/sharky-math-v1`.

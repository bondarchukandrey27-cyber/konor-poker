# Математический движок и ограничения

## Math Engine V1 boundary

`src/lib/mathEngineV1.ts` is the provenance-first orchestration boundary. It
creates stable tree keys, deduplicates jobs, persists a checkpoint, resumes
after restart, caches one validated result per tree and requires every legal
action in a result to carry the same provenance. It intentionally does not
claim to be a solver and is not connected to the UI in this branch.

The result schema stores solver name/version, exact/solver/model kind,
simulation count, error bound, assumptions and all action EVs. A result with a
missing action, non-finite number, duplicate action or mixed provenance is
rejected before it can enter the cache.

`MathResultArchive.saveBatch` is the reviewed-import boundary. It validates the
whole batch, rejects duplicate tree keys and can require one kind, EV unit,
solver name/version and model. `MathResult` values with `kind=model` must carry
both a simulation count and an error bound. Useful local commands are:

```text
npm run math:v1:range-control
npm run math:v1:manifest -- <archive-dir>
npm run math:v1:import-reviewed -- <source> <destination> <kind> <unit> [solver-name solver-version model]
```

For `kind=solver`, `solver-name` and `solver-version` are required; for
`kind=model`, `model` is required. Exact imports may omit those fields.

These commands operate on local archives only and do not import data into the
training pack, UI, Supabase or Cloudflare.

`MathQueue.metrics()` is a read-only worker diagnostic: it reports job status
counts and result/action totals split by provenance kind and EV unit. It does
not expose private cards or send data to external services.

Tree keys now use versioned `v3-` plus a cryptographic SHA-256 digest; the
archive continues to read legacy `v1-` and `v2-` keys. A queue reconstructed from a
checkpoint automatically moves `running` jobs back to `queued`, because an
in-flight solver call cannot be safely resumed after process termination.

`src/lib/mathModelEv.ts` provides a bounded deterministic Monte Carlo model for
explicitly supplied legal alternatives. It returns every alternative's model
EV, sample count, equity, standard error and 95% error bound. The assumptions
are stored in the result and explicitly label it as educational Model EV, not
solver/GTO EV.

`toModelMathResult` converts the estimate to the archive contract and stores a
conservative action-payoff EV error bound in the declared unit; the equity
confidence interval is retained separately in the estimate.

Canonical solver imports additionally persist `decisionNodes`: each node stores
an independent `actionEvs` map and `actionFrequencies` map. Validation requires
matching action keys and normalized frequencies when frequencies are present;
the legacy flattened `actions` view remains for compatibility. Imports normalize
each node's positive finite frequency sum without changing EV values; when a
batch contains multiple nodes, flattened frequencies are left null so unrelated
probability vectors are never summed together.

Resource gate: a representative 20bb/6-max MTT postflop tree was preflighted
locally at 1,315,254 nodes / 1,226 boards / 10,033 MiB estimated peak. It was
not solved on the 8-GB laptop; all large trees must pass preflight and be
reduced or scheduled on a larger machine.

Repeat the bounded measurement with `npm run math:v1:benchmark`. It prints the
resource estimate and exits with code `2` when the estimate exceeds
`MATH_MAX_PREFLIGHT_MIB` (default `512`); it never starts a solve.

## Источники

`src/lib/gtopenAdapter.ts` задаёт узкую границу импорта нормализованных
экспортов GTOpen. Принимаются только числовые EV узлов и полные частоты
стратегии; provenance solver сохраняется, а неполные или некорректные частоты
отклоняются. GTOpen не встраивается в frontend, удалённый solver не запускается,
непроверенные датасеты не импортируются.

`src/lib/mathTreePartition.ts` планирует только явно независимые board-батчи.
Каждый батч ограничен числом boards и оценкой узлов; oversized board или
дубликат немедленно отклоняется. Это планирование не объявляет связанные CFR
узлы независимыми и не заменяет проверку solver-модели.

`src/lib/mathEngineV1JsonStore.ts` предоставляет platform-neutral durable
checkpoint store: приложение передаёт функции чтения/записи JSON (например,
localStorage или серверное хранилище), а очередь после восстановления снова
ставит незавершённые `running` jobs в `queued`.

- Исходный префлоп-пак: 10,000 уникальных strategic spots; на последнем аудите все строки имели `evStatus: unavailable`. Это не числовой EV-источник.
- Full Hands: 1,100 indexed hands, из них 50 покрытых префлоп-узлов с `terminal-all-in-equity`; 1,000 полных постфлоп-раздач и 4,379 покрытых postflop decisions/actions по аудиту.
- Exact archive: `public/mtt-full-hands/preflop-ev-index.json`, политика `exact-terminal-only`.
- Approximate model: `single-node-chip-ev`; это модельная оценка с явными допущениями, не solver/GTO EV.

## Политика

Число EV можно показывать только при наличии provenance и одинаковой точки отсчёта. Вложенные фишки не считаются повторно. Equity не равна continuation EV. Частота chart action не равна EV. Если узел или достижимая альтернатива не рассчитаны, игрок получает локализованный безопасный пропуск/ожидание, а не выдуманное действие.

## Актуальное покрытие

Exact preflop archive: 50 узлов из 10,000 исходных ситуаций (0.5% библиотеки). Полные доступные пользователю действия в этих exact узлах должны иметь числовые альтернативы; глобальное утверждение о 100% EV-покрытии приложения недопустимо. Для chart-only и неполных ветвей покрытие отсутствует.

## Следующий математический этап

Расширять archive только воспроизводимым перебором/rollout с сохранённой моделью, числом симуляций и погрешностью. Не маркировать это как GTO без solver-доказательства; после каждого расширения обновлять `audit:mtt-ev` и регрессионные тесты.

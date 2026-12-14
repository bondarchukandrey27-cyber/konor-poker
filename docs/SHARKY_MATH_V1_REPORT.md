# SHARKY Math Engine V1 — отчёт

Дата: 2026-12-13  
База: `fc42a9e`  
Ветка: `codex/sharky-math-v1`

## Исследование

### GitHub Actions control environment

The repository is public, so standard GitHub-hosted runners are available at no
charge under GitHub's current Actions terms. The documented `ubuntu-latest`
standard runner provides 4 vCPU, 16 GB RAM and 14 GB SSD; jobs run in a fresh
isolated VM. The workflow is deliberately restricted to
`codex/sharky-math-v1` push/PR events and `workflow_dispatch`, and it never
targets `main` or production. The workflow uses this runner only for bounded
preflight, solver smoke/control calculations and tests. A 10,033 MiB estimate
is rejected before allocation when the configured safe budget is 1,024 MiB;
this is a safety admission check, not a claim that the full tree was solved.
The workflow also records `/usr/bin/time -v` peak resident memory and elapsed
time for the solver controls and quality gate in the uploaded non-secret
artifact.
The first run containing this measurement step completed successfully on
commit `3671263`: [Actions run 49057796372](https://github.com/bondarchukandrey27-cyber/konor-poker/actions/runs/49057796372).
Both `cpu-control` and the bounded GTOpen CPU smoke completed successfully;
the run did not attempt the rejected large tree.
After exposing the resource summary in the workflow summary, the follow-up
run on `e36a1f4` also completed successfully: [Actions run 49058133108](https://github.com/bondarchukandrey27-cyber/konor-poker/actions/runs/49058133108).
Sources: [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage),
[runner selection and specifications](https://docs.github.com/en/actions/how-tos/write-workflows/choose-where-workflows-run/choose-the-runner-for-a-job).

### Текущий Rust-сервис

`solver-service` — локальный Axum HTTP-сервис над MIT-движком `ucsandman/postflop`, закреплённым на commit `5fc7ee3d...`. Он поддерживает preflight оценки дерева, DCFR-сессии, batch hand processing, action EV cache, ограничение параллельных расчётов и оценку пикового потребления памяти. Existing tests cover exhaustive river/flop/turn checkdown controls and action-EV consistency.

### GTOpen

Публичный репозиторий MatthewPDingle/GTOpen распространяется под Apache-2.0. Он предлагает CPU/CUDA heads-up postflop CFR, multiway preflop lab для 2–9 игроков, ICM, side pots и экспорт результатов через локальный web UI/сохранения. Community training dataset публикуется отдельно под CC BY 4.0. Код и данные GTOpen в SHARKY не копировались.

GTOpen CPU-only theoretically compatible with the laptop, but its documented benchmark is for a much stronger RTX 3090. With i7-8550U, 8 GB RAM and MX150, only minimal trees and one foreground job are safe. Large flop trees or broad batch solves must be rejected by a memory preflight rather than started blindly.

### Архитектурное решение

Не заменять текущий Rust engine и не подключать GTOpen напрямую к Telegram/Cloudflare. Рекомендуемый путь: локальный worker/CLI adapter → canonical `MathResult` → durable queue/checkpoint/cache → reviewed import into the existing archive. Every imported result must retain solver, version, method, simulation count, error bound and assumptions. Chart frequencies remain separate from EV.

## Реализовано

Добавлен независимый `src/lib/mathEngineV1.ts`:

- stable deterministic tree keys;
- `MathQueue` with priority, deduplication, running/completed/failed states;
- checkpoint abstraction and in-memory implementation for tests;
- validated exact/solver/model result schema;
- action-level provenance consistency;
- cache replacement by tree key and restart resume.
- bounded retry for failed jobs, without retrying completed trees.
- one-job worker operation that checkpoints success or failure around a solver executor.
- MathResult теперь требует явную единицу EV (`bb` или `chips`) и отклоняет невалидные или смешанные результаты.
- Action results сохраняют frequency из solver batch или `null`, если источник её не предоставляет; значения вне диапазона 0–1 отклоняются.
- Если частоты присутствуют, проверяется полнота и сумма с допуском `0.0001`; частичные или не нормализованные mixes отклоняются.
- После перехода на поле `ev` повторный control→archive→audit цикл завершился `status: ok`: 1 result и 2 actions.
- Batch control-run расширен до 2 synthetic hands: архив содержит 2 independent tree keys и 4 actions; audit завершился `status: ok`. Предыдущая попытка с hand вне configured range была корректно отклонена.

Добавлен Node-only `src/lib/mathEngineV1Adapter.ts`: он вызывает существующие
`/preflight` и `/batch`, применяет timeout, сохраняет HTTP-ошибки без тела
запроса и не отправляет batch, пока RAM admission не разрешит дерево.

Добавлен `src/lib/mathEngineV1Canonical.ts`: batch-решение преобразуется в
канонический SHARKY result только если каждая decision имеет одинаковое число
действий и числовых action EV. Неполные или NaN-ответы отклоняются до кэша.
Adapter получил `batchCanonical`, поэтому импорт возможен только для ровно
одной проверенной solver hand; многорукие/неполные ответы не принимаются.
Для batch-пакетов добавлен `batchCanonicalMany`: каждая hand получает отдельный
tree key и валидируется независимо.

Добавлен Node-only `MathResultArchive`: validated results сохраняются в отдельный
каталог `v1-*.json` атомарно, перечитываются после перезапуска и защищены от
path traversal. Архив не подключён к пользовательскому тренировочному пакету.

Для воспроизводимого control-run создан `npm run math:v1:control`. Он требует
локально запущенный solver-service, ограничивает RAM через environment variables
и пишет результат только в `work/math-v1-archive` (этот каталог не коммитится).

`npm run math:v1:audit -- <archive-dir>` выполняет read-only проверку архива:
schema, provenance, уникальность действий и конечность EV. Он не пересчитывает
EV и не заменяет независимые solver/equity тесты.

Control-run выполнен с архивом в системном Temp: создан `v1-19a84551.json`,
сохранены 2 EV-действия hero seat, provenance `kind=solver`. Событие
оппонента без action EV намеренно исключено; оно не объявляется рассчитанным.
Повторяемый вывод control-архива: `check = 0.75 BB`, `bet = 1.1000000238 BB`.
Эти числа считаются solver EV данной конфигурации, а не GTO для других узлов.

Для локального worker добавлен Node-only `src/lib/mathEngineV1Persistence.ts`:
checkpoint записывается во временный JSON и атомарно переименовывается, поэтому
перезапись не оставляет частичный state. Модуль намеренно не импортируется
клиентом или Cloudflare browser bundle.

Игровые файлы `MttTrainer.tsx`, `mttFullHands.ts`, `mttPreflopEvGate.ts` не изменялись. UI, Cloudflare, Supabase и production data не изменялись.

## Проверки

- `npm test -- --run src/lib/mathEngineV1.test.ts`: **4/4 passed**.
- `npm test -- --run src/lib/mathEngineV1Persistence.test.ts`: **1/1 passed**.
- `npm test -- --run src/lib/mathEngineV1Adapter.test.ts`: **3/3 passed**.
- Combined Math Engine V1 suite after canonical adapter: **12/12 passed**.
- Archive validation/persistence: **2/2 passed**.
- Canonical control-run: **1 archived solver result**, 2 complete hero actions; no UI/data-pack import.
- `npm run typecheck`: **passed**.
- `cargo test --manifest-path solver-service/Cargo.toml`: **9 tests passed**.
- Independent preflop equity checker: **4/4 control pairs passed**. Each pair enumerated 10,273,824 boards; maximum table error was 0.00000595 (AA/KK), below the 0.0000101 tolerance.
- Full source-pack audit: **10,000/10,000 unique strategic spots**, 0 invalid; 153 unique hand labels, 9 hero seats, 6/8/9-player tables, and `evStatus: unavailable` for all 10,000 rows. This confirms the source pack is structurally healthy but not a numeric EV archive.
- Latest local quality gate after reviewed queue deduplication: **73 test files / 460 tests passed**, localization audit scanned 127 user-facing files, and the preflop audit remained 10,000 unique IDs/strategic spots with 0 invalid rows and `evStatus.unavailable=10000`.
- Latest bounded Model EV benchmark: 10 scenarios × 2,000 simulations (20,000 total samples), 3 explicit alternatives per scenario, 1,900.35 ms elapsed, RSS delta 3.78 MiB, reproducible, maximum 95% EV error bound 0.173058. This is explicitly educational Model EV, not solver/GTO EV.
- Added `npm run math:v1:analyze-pack`, a read-only grouping audit over all 10,000 rows. The current pack contains 10,000 unique IDs, 804 strategic configuration groups, and `evStatus.unavailable=10000`; no row is promoted to numeric EV by this analysis. Groups retain representative hands and action names for later solver scheduling.
- Added `npm run math:v1:plan-pack`, which turns those 804 groups into deterministic SHA-256 `v3-` queue jobs with representative hands, source IDs, priority for close/mixed charts, and an explicit `pending`/`numericEvJobs=0` status. It is a planning artifact only and never infers EV.
- The planner supports `--max-jobs N`; it reports `totalJobs` and `deferredJobs` so bounded runs cannot silently discard the remaining queue. The bounded planner test and cloud control both pass.
- Full Hands audit: 1,100 indexed hands; preflop 50/1,100 decisions covered (100 actions), flop 1,306/1,306, turn 638/638, river 435/435; 1,000 complete postflop hands, no audit errors, maximum exploitability `0.49512017%` of pot.
- Full project quality gate after batch/unit changes: **67 test files / 424 tests passed**, localization audit scanned 122 user-facing files, and the 10,000-pack audit remained unique with 0 invalid rows.
- Full project quality gate after frequency normalization: **67 test files / 425 tests passed**, localization audit scanned 122 user-facing files, and the 10,000-pack audit remained unique with 0 invalid rows. The independent archive auditor now rejects partial or non-normalized action mixes as well.
- Full project quality gate after reviewed provenance import: **68 test files / 432 tests passed**, localization audit scanned 123 user-facing files, and the 10,000-pack audit remained unique with 0 invalid rows.
- Full project quality gate after assumptions validation: **68 test files / 433 tests passed**, localization audit scanned 123 user-facing files, and the 10,000-pack audit remained unique with 0 invalid rows.
- Full project quality gate after model-EV provenance validation: **68 test files / 434 tests passed**, localization audit scanned 123 user-facing files, and the 10,000-pack audit remained unique with 0 invalid rows.
- Full project quality gate after timestamp validation: **68 test files / 435 tests passed**, localization audit scanned 123 user-facing files, and the 10,000-pack audit remained unique with 0 invalid rows.
- Boundary audit `git diff --name-only fc42a9e..HEAD` содержит только Math Engine V1, scripts, package metadata и документацию; запрещённые `MttTrainer.tsx`, `mttFullHands.ts`, `mttPreflopEvGate.ts`, Supabase, Wrangler/Cloudflare и app entry files отсутствуют.
- Совместимость с PR #2 ChatGPT (`P0: prevent unpriced preflop actions and mismatched archive EV`) проверена через публичный GitHub API: PR открыт и mergeable, его база — `fc42a9e`; изменены только `MttTrainer.tsx`, `mttFullHands.*` и `mttPreflopEvGate.*`, пересечений с веткой Math Engine нет.
- Добавлен `docs/SHARKY_MATH_V1_LICENSES.md` с проверенным реестром MIT/Apache-2.0/CC BY 4.0 границ и запретом импортировать непроверенные solver-базы или GTOpen dataset.
- GTOpen normalized imports теперь проходят тот же canonical `MathResult` validator, что и native solver imports; malformed `v3-` keys отклоняются до записи в архив.
- `cargo build --release --locked --manifest-path solver-service/Cargo.toml`: **passed** in 1.99s using the existing CPU-compatible Rust service.
- Local HTTP smoke: `/health` returned `ok`/`postflop-dcfr-rust`; a minimal river preflight returned 9 nodes, 1 board and estimated peak `268435584` bytes under a 512 MiB service limit. The process was stopped after the check.
- Local HTTP batch: one synthetic hand on the same minimal tree returned 2 iterations, 1 hand, 3 events and no error (`payoff_unit=chips`). This is a service integration smoke result, not a new SHARKY training EV import.
- Повторный локальный control-run на release-бинарнике: 2 synthetic river hands (`AsAc` и `AhAd`), 2 независимых tree keys, 4 действия; архивный аудит `status: ok`. Для обеих симметричных рук solver вернул `check=0.75` и `bet=1.100000023841858` chips с частотами `0.1/0.9`. Это воспроизводимый результат минимального фиксированного дерева, а не обобщённый GTO-результат.
- Добавлен отдельный standard-range control (`scripts/run-math-v1-range-control.ts`): Rust parser сам развернул `AA` против `KK`, четыре samples дали 4 независимых дерева и 8 действий, архивный аудит `status: ok`. На фиксированном river tree для всех четырёх AA-комбинаций получены `check=-0.25` и `bet=0.10000000149011612` chips с частотами `0.1/0.9`. Это solver EV конкретной модели/дерева, не общий GTO-чарт.
- Добавлен weighted-range control (`scripts/run-math-v1-weighted-control.ts`, `AA:0.5` против `KK:0.75`): 2 samples, 2 независимых дерева, 4 действия, архивный аудит `status: ok`. EV сохранился `check=-0.25`, `bet=0.10000000149011612` chips, а action frequencies остались `0.1/0.9`; веса диапазона не были ошибочно записаны как частоты действий.
- Добавлен strategy-notation control (`scripts/run-math-v1-strategy-control.ts`, `AKs` против `QQ+`): 2 samples (`AsKs`, `AhKh`), 2 независимых дерева и 4 действия; архивный аудит `status: ok`. Для обеих рук на фиксированном дереве solver вернул `check=-0.25`, `bet=0.10000000149011612` chips с частотами `0.1/0.9`.
- Добавлен mixed weighted control (`scripts/run-math-v1-mixed-control.ts`): `AKs:0.25,AKo:0.5` против `QQ+:0.75`. Два samples (`AsKs`, `AhKd`) дали 2 независимых дерева и 4 действия; архивный аудит `status: ok`, EV `check=-0.25`, `bet=0.10000000149011612` chips, frequencies `0.1/0.9`.
- Добавлен `buildMathArchiveManifest` (`src/lib/mathEngineV1Manifest.ts`): пакет агрегируется только после `validateMathResult`, проверяет уникальность `treeKey` и отдельно считает results/actions по `kind`, unit и solver version.
- Добавлен CLI `npm run math:v1:manifest -- <archive-dir>`; на свежем AA/KK архиве он сформировал manifest с 4 solver results, 8 actions, `byUnit.chips=4`, `byKind.solver=4` и одним solver version.
- `MathResultArchive.saveBatch` теперь выполняет reviewed import: сначала валидирует весь batch и manifest, затем проверяет конфликты tree keys и только после этого пишет результаты; частичный/повторный импорт отклоняется.
- Добавлен `assertMathImportCompatible`: reviewed import может явно требовать один `kind`, одну EV-единицу и при необходимости конкретную версию solver; смешение Exact/Solver/Model, `bb/chips` или solver provenance отклоняется до записи.
- Добавлен CLI `npm run math:v1:import-reviewed -- <source> <destination> <kind> <unit>`. Полный локальный прогон перенёс 4 solver results/8 actions в отдельный архив, исходник не изменился, destination прошёл `math:v1:audit` со статусом `ok`.
- Reviewed batch import теперь атомарно сохраняет `manifest.json` рядом с результатами; тест подтверждает наличие и schema version манифеста в destination archive.
- CLI reviewed import теперь принимает необязательные `solver-name solver-version model`; при их указании несовпадение provenance отклоняется. Проверен импорт 4 результатов с контрактом `konor-mtt-solver-service/local-release/dcfr-action-ev`.
- Негативный CLI-тест с неверной моделью завершился exit code `1`; destination не создан и файлов результата `0`, то есть provenance mismatch не оставляет частичный архив.
- CLI дополнительно требует solver name/version для `kind=solver`; негативный запуск без них завершился exit code `1`, destination отсутствует.
- CLI требует явное имя модели для `kind=model`; негативный запуск без model name завершился exit code `1`, destination отсутствует.
- Для `kind=model` добавлена обязательная проверка `simulations` и `errorBoundBb`; приближённый EV без размера выборки и погрешности не может попасть в архив.
- Добавлена проверка `completedAt`: архив принимает только результаты с корректным ISO timestamp расчёта.
- Tree keys переведены на версию `v3-` с криптографическим SHA-256 digest; чтение legacy `v1-`/`v2-` archive keys сохранено. Добавлен тест различия canonical trees.
- При восстановлении `MathQueue` незавершённые `running` jobs переводятся обратно в `queued` с диагностикой `Recovered after worker restart`; добавлен regression test.
- Добавлен bounded deterministic Monte Carlo модуль `src/lib/mathModelEv.ts`: для всех явно переданных легальных альтернатив возвращаются Model EV, число симуляций, equity, standard error и 95% error bound. Допущения явно помечают результат как educational Model EV, не solver/GTO.
- Canonical solver imports теперь сохраняют отдельные `decisionNodes` с независимыми `actionEvs` и `actionFrequencies`; валидатор проверяет совпадение action keys и нормализацию частот. Старый flattened `actions` сохранён для совместимости.
- `toModelMathResult` переносит Monte Carlo estimate в provenance-first archive contract и записывает консервативную погрешность EV в объявленных единицах; equity CI остаётся отдельным полем estimate.
- `MathQueue.metrics()` добавляет диагностические counts jobs/results/actions по status, provenance kind и EV unit; это read-only сводка для bounded worker и аудита.
- `MathQueue.enqueuePlan` принимает reviewed deterministic queue plan напрямую, сохраняет приоритеты и checkpoint-состояние, но не создаёт MathResult до завершения solver executor.
- Повторная проверка Rust после завершения adapter/import workflow: `cargo test --manifest-path solver-service/Cargo.toml` — 9 solver tests passed; `cargo build --release --locked` — успешно.
- Свежий изолированный CPU-only smoke на текущей ветке: release service поднят только на `127.0.0.1:8787`, `math:v1:range-control` создал 4 независимых solver tree keys/8 действий в каталоге вне репозитория; обновлённый archive auditor для v3-ключей завершился `results=4`, `actions=8`, `status=ok`. Процесс после прогона остановлен.
- Ограниченный preflight первого полного MTT-дерева (`mtt-20-6-hj-46eedbc16033748f`) показал `1,315,254` nodes, `1,226` boards и оценку пика **10,033 MiB** (solver storage `4,884 MiB`). Это объективно выше 8-ГБ ноутбука; дерево не запускалось, а результат подтверждает необходимость обязательного preflight и дробления/упрощения деревьев.
- Добавлен воспроизводимый `npm run math:v1:benchmark`: он измеряет тот же preflight, печатает `withinBudget` и завершается кодом `2` при превышении `MATH_MAX_PREFLIGHT_MIB` (по умолчанию 512 MiB), не начиная solver. На контрольном дереве получено `10033.27 MiB`, `withinBudget=false`.
- Existing Rust tests include analytic checkdown EV, exhaustive runout comparisons, cache isolation and batch tree reuse.

Полный `npm run check` повторно выполнен после последних изменений: **72 test files / 456 tests passed**, TypeScript без ошибок, localization audit и аудит 10,000 preflop spots прошли. Включены проверки JSON checkpoint store, независимого batch-планировщика и GTOpen import boundary. Rust solver tests: **9 passed**. Тот же quality gate, ресурсный preflight, solver controls и bounded Model EV benchmark проходят в GitHub Actions на рабочей ветке. Preflight безопасно отклоняет дерево `1,315,254` nodes / `1,226` boards с оценкой `10,033.27 MiB` при лимите `1,024 MiB`; само дерево не запускается. OpenNext build, Cloudflare deploy и массовый GTOpen solve намеренно не запускаются на этом этапе: ветка ограничена математической инфраструктурой, а запуск широких деревьев на 8 ГБ RAM небезопасен.

## Результаты и ограничения

Числовые новые EV не выдумывались и не добавлялись в тренировочные данные. Exact archive SHARKY по-прежнему содержит 50 terminal nodes; исходный пакет 10,000 строк остаётся chart-only там, где нет provenance EV. GTOpen не клонировался и не собирался в репозитории, поэтому совместимость подтверждена аудитом документации, а не локальным build. Повторная shallow-clone попытка в системный Temp не завершилась в текущем сетевом окружении и была остановлена; рабочее дерево SHARKY не затронуто.

## Следующий этап

1. Расширять пакет воспроизводимых solver-деревьев только после resource review и bounded batch-планирования.
2. Сопоставить новые узлы с независимым перебором и обновлять manifest/audit после каждого пакета.
3. После математической проверки — отдельным review импортировать результаты в архив exact/solver/model; пользовательский training pack не изменять автоматически.

## Контроль SHARKY Complete EV Engine, 2026-12-14

- Ветка `codex/sharky-complete-ev`, актуальный коммит `be8d871`.
- Rust и GTOpen подключены к изолированному Solver EV столу. Сохранены два bounded river-сценария с 476 числовыми значениями действий.
- Для GTOpen и Rust выполнена независимая проверка по совместимым комбинациям и блокерам. Максимальное расхождение с перебором не превысило `0.000000158 BB`.
- Добавлены точные HU all-in расчёты на flop и turn. Добавлен exact multiway river all-in с eligibility main/side pots.
- Monte Carlo continuation EV сохраняет `samples`, ESS, standard error, paired gap error и метод расчёта. При ESS ниже 100 выполняется повторный проход на 4096 выборках.
- Полный прогон 1000 HU/3-way траекторий завершился с 2503 решениями и 10554 альтернативами. Улицы: preflop 1092, flop 642, turn 462, river 307. Завершения: showdown 582, uncontested 418.
- Полный проектный quality gate после изменений: 86 test files, 502 tests passed, TypeScript без ошибок, production build успешно.
- Мобильный браузерный harness на 375, 390 и 430 CSS px проверил украинский и английский интерфейс, 24 раздачи, 64 решения и все отображённые EV-альтернативы.
- Аудит исходного preflop pack отдельно подтверждает: 10000 уникальных strategic spots, но `evStatus.unavailable = 10000`. Они не импортированы как EV и не должны считаться solver-покрытием.
- Аудит Full Hands: 1100 preflop decisions, 50 covered terminal nodes, 1306 flop, 638 turn и 435 river decisions с postflop coverage.
- Production Cloudflare, Supabase и main не изменялись. Полное EV-покрытие всех 10000 префлоп-ситуаций и всех динамических ветвей остаётся незавершённым.

Локальный benchmark облегчённого Model EV: 10 сценариев × 2,000 симуляций (20,000 samples), 3 альтернативы на сценарий, 1.542 s и прирост RSS 4.54 MiB; максимальная 95% EV-погрешность `0.173058` в единицах payoff рассчитана по выборочной дисперсии каждого action payoff. Результат явно помечен как educational Model EV, не solver/GTO EV. Для каждой альтернативы сохраняется отдельная погрешность; теперь она также записывается в provenance-архив `MathResult.actionErrorBounds`, поэтому bounds не теряются при импорте и восстановлении.

Дополнительный локальный контрольный прогон после последней проверки выполнен на release solver service с четырьмя независимыми samples. Архив создан вне репозитория (в изолированном каталоге Codex): четыре SHA-256 tree key, по два действия на узел; архивный аудит подтвердил `4 results / 8 actions / status ok`. Эти значения являются фактическим ответом локального `konor-mtt-solver-service` для минимального фиксированного river tree, а не оценкой GTO для пользовательской библиотеки.

Добавлен консервативный планировщик независимых board-батчей (`mathTreePartition.ts`): он дробит только явно независимые boards по лимитам узлов и отклоняет oversized или повторные boards, не подменяя связанный CFR расчёт приближением.

Аудит актуальной документации GTOpen уточнил безопасный путь пакетного запуска: `solve-cli batch spot.json boards.txt [iterations] [target]` создаёт `batch_results.json` и отдельные сохранения boards. SHARKY пока не запускает этот CLI автоматически; результаты должны проходить нормализованный импорт, проверку provenance и независимые лимиты памяти. Документированные CPU-времена GTOpen относятся к чужому оборудованию и не используются как оценка для ноутбука.

CPU-only smoke build официального GTOpen workspace фактически прошёл в отдельном job [workflow 49049867325](https://github.com/bondarchukandrey27-cyber/konor-poker/actions/runs/49049867325). Это подтверждает совместимость сборки на Linux runner, но не является solve/convergence benchmark и не переносит GTOpen исходники в SHARKY.

В workflow добавлен ограниченный контрольный solve: `solve-cli batch` на десяти независимых canonical boards, двух итерациях, одном CPU-потоке и минимальном дереве с одной ставкой 50% pot на каждой улице. Он проверяет фактическое построение `SpotConfig`, CPU-расчёт, запись `batch_results.json`, числовые `ev_oop`/`ev_ip` и сохранение pot-share инварианта для каждой строки; это smoke-test совместимости, не доказательство сходимости GTOpen.
Результат `batch_results.json` настроен на загрузку как non-secret Actions artifact `gtopen-cpu-spot-smoke`, чтобы числовые значения можно было проверить после запуска без коммита solver-выхода.
Первый run `49052089618` подтвердил сборку GTOpen, но smoke-команда завершилась до solver-расчёта: файл boards был разбит по пробелам на три токена (`As`, `Kd`, `7c`). После исправления формата run [49052443653](https://github.com/bondarchukandrey27-cyber/konor-poker/actions/runs/49052443653) подтвердил одно-board smoke. Расширенный run [49053012027](https://github.com/bondarchukandrey27-cyber/konor-poker/actions/runs/49053012027) завершился успешно и artifact `16650312353` содержит три фактических результата (2 CPU iterations): `AsKd7c`: OOP `6.311817702125101`, IP `-0.3118178189933008`, exploitability `57.5353645810894%`; `AhKc7d`: OOP `6.311817578708424`, IP `-0.3118177205908532`, exploitability `57.53536302279804%`; `QsJh2c`: OOP `6.088329592643426`, IP `-0.08832956998668916`, exploitability `47.364253142656175%`. Для всех строк проверен `EV OOP + EV IP ≈ pot=6`. Это bounded контроль совместимости, не сходимость и не GTO-решение для SHARKY training pack.

Run `49053526878` завершён успешно: десять boards, две CPU-итерации, artifact `gtopen-cpu-spot-smoke` (ID `16649878801`). Получены фактические значения EV (OOP/IP): `AsKd7c 6.311817702/-0.311817819`, `AhKc7d 6.311817579/-0.311817721`, `QsJh2c 6.088329593/-0.088329570`, `AcQd7h 6.381631862/-0.381631760`, `KsQh2d 6.678394491/-0.678394528`, `JcTc4s 1.589334183/4.410665004`, `9h8d2c 6.379153382/-0.379153460`, `Ad7d3c 3.402160016/2.597840350`, `Kh9s9c 6.372151293/-0.372151403`, `5s4s2h 6.295839783/-0.295840141`; для всех строк `EV OOP + EV IP ≈ 6`. Текущий head ветки: `8d7fc42` (`ci: scan tracked files for secrets`). После ten-board smoke добавлялись только безопасные Math Engine/CI-аудиты; solver-выходы и production не изменялись.

## Сводный статус передачи

- Реализовано: provenance-first `MathResult`, очередь/checkpoint, bounded solver adapter, canonical batch import, атомарный архив, frequency validation, archive manifest, reviewed import CLI и solver/model compatibility checks.
- Проверено фактически: Rust CPU solver, exact/standard/weighted/suited/plus/mixed range controls, независимый archive audit и полный project quality gate.
- Pull Request #2 (`codex/chatgpt-v3-ev-gate-20261213`) проверен read-only: основан на `fc42a9e`, изменяет только `MttTrainer.tsx`, `mttFullHands.ts` и `mttPreflopEvGate.ts` с тестами; Math Engine-модули не затронуты. Полный quality gate текущей ветки проходит независимо.
- Не выполнено: импорт EV в пользовательские 10,000 ситуаций, массовый GTOpen solve, Cloudflare/Production deployment и изменения UI. Это намеренно исключено из ветки Math Engine V1.
- Оборудование: i7-8550U, 8 GB RAM, MX150. Безопасный профиль — минимальные деревья и один foreground worker; широкие деревья должны проходить RAM preflight и выполняться пакетно после отдельного resource review.
- Рекомендуемый следующий шаг: запуск `npm run math:v1:range-control`, затем `npm run math:v1:manifest -- <archive>`, затем reviewed import с обязательными `kind/unit/solver/version/model` в отдельный архив.

## Контроль EV-покрытия продолжений, 2026-12-14

- В коммите `3706c08` добавлена строгая provenance-проверка префлоп-пака: строки `exact`/`approximate` без непустого источника расчёта отклоняются до загрузки, а chart-only строки остаются `unavailable`.
- В коммите `941764e` добавлен `assertCompleteEvCoverage` для continuation EV. Перед возвратом результата проверяются количество, порядок и идентичность всех legal actions, а также конечность EV и стандартной ошибки каждой альтернативы.
- Независимый тест guard: 2 теста; targeted continuation suite: 11 тестов; TypeScript-проверка без ошибок. Предыдущая проверка 1000 HU/3-way траекторий сохраняет `23984` действий и числовую оценку каждой выданной альтернативы.
- Полный актуальный quality gate после нормализации continuation policy: **89 test files / 506 tests passed**; TypeScript без ошибок. В него входят 10,000 deterministic preflop trajectories, 1,000 priced HU/3-way postflop trajectories, exhaustive evaluator census и EV coverage guard.
- Текущий head ветки: `57e18f1`. Изменения отправлены в `codex/sharky-complete-ev`; main, Cloudflare и Production Supabase не изменялись.
- В `e8b4fd2` continuation policy нормализует параметрические fold/aggression priors: отрицательная вероятность и масса, отличная от единицы, больше не попадают в Monte Carlo reach weights. Добавлен regression-тест на экстремальный профиль соперника.
- Команда `npm run math:v1:synthetic-push-fold` после исправления банка генерирует 2,704 уникальные terminal all-in строки на основе существующей equity matrix; 1,613 имеют положительный Call EV. Добавлены `validateTerminalBbV2Batch` и loader с проверкой exact payoff equation, rounding tolerance, уникальности и `foldEv=0`; эти данные остаются отдельным exact terminal catalog и не подменяют GTO continuation EV.
- Добавлен `terminalTrainingQueue`: он выдаёт только неповторённые exact terminal rows, возвращает обе числовые альтернативы с provenance/error bound и после исчерпания возвращает `null`, не повторяя ситуацию молча. Это безопасная интеграционная точка для последующего UI-подключения без подмены chart frequencies.
- Добавлен `verifiedTerminalTraining`: единый loader/selector возвращает terminal spot вместе с exact Call/Fold alternatives и использует persisted strategic keys для исключения повторов; UI-ветка пока не изменена.
- Terminal validator дополнительно проверяет `finalPot = pot + call - returned`, поэтому исходная ошибка с пропущенной ставкой соперника теперь ловится до импорта; добавлен regression-тест на несовместимый банк.
- Добавлен независимый `exactTerminalAllInEv` для полностью известных HU/multiway all-in состояний: он перебирает все легальные runouts, использует фактическую eligibility main/side pots и возвращает EV относительно вложения в текущем решении. Контрольные тесты покрывают HU river и three-way side pot.
- Добавлен `exactMultiwayRangeAllInEv` для небольших явно заданных weighted ranges: он перебирает непересекающиеся комбинации и все runouts, сохраняет веса, распределяет main/side pots и отклоняет расчёт при превышении exact state budget вместо подмены его Monte Carlo.
- Входной контракт weighted multiway теперь отклоняет повторные seat IDs, hero среди opponents и дублирующиеся комбинации в одном диапазоне; это предотвращает двойной вес и неоднозначную side-pot eligibility.
- Добавлен независимый weighted-mean контроль: range-weighted EV совпадает с ручным средним двух exhaustive known-hand расчётов при весах 1:3.
- Добавлен `terminalAllInToMathResult`: exact known-hand terminal EV теперь может быть импортирован в provenance-first `MathResult` с SHA-256 tree key, отдельными EV/actions, `frequency: null`, нулевой погрешностью exhaustive расчёта и документированными допущениями; адаптер проходит `validateMathResult`.
- `terminalRowToMathResult` теперь переносит строки validated `terminal-bb-v2` в тот же archive contract: сохраняет exact call/fold EV, rounding bound, pot/call/return assumptions и отдельные action nodes без приписывания chart frequencies.
- `terminalRowsToMathResults` собирает reviewed batch и отклоняет коллизии tree keys до передачи в `MathResultArchive.saveBatch`; контрольный пакет из 25 строк даёт 25 уникальных SHA-256 ключей.
- Batch adapter и `math:v1:import-terminal` поддерживают явный `--completed-at`; при фиксированном ISO timestamp повторный импорт даёт побайтно одинаковые MathResult, сохраняя воспроизводимость reviewed archive.
- `MathResultArchive.saveBatch` теперь также принимает `generatedAt`; два независимых 25-row import с одинаковым `--completed-at` дали идентичный `manifest.json` и по 25 результатов.
- Добавлен CLI `npm run math:v1:import-terminal -- <archive-dir> --limit=N`. Изолированный smoke импортировал 25 результатов/50 actions и прошёл audit `status: ok`; полный импорт всех 2,704 строк создал 2,704 MathResult/5,408 actions во временном каталоге вне репозитория, audit также завершился `status: ok`. Production archive и пользовательские данные не изменялись.
- Полный актуальный quality gate после deterministic archive manifest изменений: **94 test files / 521 tests passed**; TypeScript без ошибок. Включены 10,000 preflop trajectories, 1,000 priced HU/3-way paths, exact multiway controls, terminal catalog validators и archive adapters.
- В коммите `08786b2` очередь verified terminal training дополнительно валидирует весь каталог перед выдачей: уникальный strategic key, две числовые альтернативы, provenance `terminal-all-in-equity` и конечную погрешность. Дубликаты и NaN отклоняются до пользовательской выдачи. Targeted suite: 4 теста; полный gate: **95 test files / 522 tests passed**; TypeScript без ошибок.
- Повторный `npm run build` запустил генерацию диапазонов и Next.js, но завис на этапе Next build без ошибки; процесс остановлен, Cloudflare/Production не затронуты. Это остаётся отдельным инфраструктурным ограничением, не математическим результатом.
- В `ffdacba` добавлен тест, читающий фактический `public/terminal-bb-v2.json`: все 2,704 строки проходят terminal и queue validation; 1,613 имеют положительный exact Call EV.
- После EV provenance и preflop-deal gates полный последовательный quality gate (`--maxWorkers=1 --minWorkers=1`) завершился без ошибок: **95 test files / 526 tests passed**. Параллельный режим ранее дал только Vitest worker timeout при том же наборе успешных тестов; это устранено выбором последовательного режима для воспроизводимого gate.
- Повторная диагностика `npm run build:clean` подтвердила отдельный Windows/Next.js блокер: `.next` удерживается процессом (quarantine получает `EPERM`), после чего Next.js печатает только конфигурацию и не завершает процесс. Сборка остановлена без публикации; математические тесты от этого не зависят.
- Проверен безопасный обход через `NEXT_DIST_DIR=.next-sharky-check`: Windows запрещает создание даже нового каталога в рабочей копии (`EPERM`), поэтому workaround требует освобождения/исправления прав каталога вне кода. Никакие существующие артефакты не удалялись.
- В `3f90759` добавлен бесплатный GitHub Actions workflow `.github/workflows/math-engine-gate.yml`: на push/PR рабочей ветки запускаются `npm ci`, `npm run typecheck` и последовательный полный Vitest gate (`95/526`) без секретов и без публикации.
- Прямой адаптер `terminal-bb-v2` в старый `MttTerminalEv` намеренно не добавлен: этот контракт требует стратегические `frequencies`, которых exact catalog не содержит. Подстановка 0/1 была бы выдуманными частотами; verified rows остаются в provenance-first `MathResult`/queue контракте до появления подтверждённых частот.
- Rust `solver-service` проверен с вынесенным `CARGO_TARGET_DIR` в системный Temp: сборка upstream postflop engine завершилась, **9 solver unit-тестов passed** (river analytic value, flop/turn exhaustive runouts, cache privacy/reuse, batch/session validation). Исходный checkout не получил build-артефактов.
- Повторный smoke-запуск release-бинарника в фоне подтвердил HTTP health: `GET http://127.0.0.1:8787/health` вернул **200** и `{"status":"ok","engine":"postflop-dcfr-rust"}`; процесс после проверки остановлен.
- HTTP preflight smoke на том же сервисе прошёл с минимальным river tree: `decision=4`, `chance=0`, `fold=2`, `showdown=3`, `total=9`, `strategy_entries=8`, `estimated_peak_bytes=268435584`; процесс остановлен после ответа.
- HTTP `/batch` smoke с двумя синтетическими hands вернул `iterations=2`, `hands=2` и числовые action EV `[0.75, 1.100000023841858, -1.0, -2.0]`; процесс остановлен после ответа. Значения получены от Rust solver API, не сгенерированы UI/LLM.
- В `4f4016b` HTTP-клиент дополнительно валидирует EV каждого solver decision/event перед возвратом в UI: action count, finite EV, `bb`, best EV и losses.
- После solver-client gate полный последовательный quality gate завершился без ошибок: **95 test files / 532 tests passed**; включены 10,000 префлоп-траекторий, 1,000 HU/3-way continuation paths, verified catalog exhaustion и solver client EV validation.
- Финальный secret/file scan не обнаружил реальных ключей; найдены только документированные placeholders (`replace-locally`) и имена env-переменных. Крупные tracked-файлы — игровые datasets (`all.json`, preflop pack, solver range index), не секреты.

## Контрольный прогон 2026-12-14

- Последовательная проверка на текущем HEAD `90ab4f1`: TypeScript без ошибок, **95 test files / 532 tests passed**. В частности, завершены 1000 полных HU/3-way траекторий (`6185` узлов, `23984` альтернативы, `721` showdown) и 1000 интерактивных раздач (`10554` оценённых альтернатив; улицы preflop/flop/turn/river).
- Rust solver-service: `cargo test --locked` — **9 тестов passed**.
- Bounded preflight полного первого MTT-дерева выполнен через локальный release HTTP-сервис: `1315254` узлов, `1226` boards, расчётный пик `10033.27 MiB` при лимите `512 MiB`; результат `withinBudget=false`, поэтому solver не запускался. Это защитный отказ, а не ошибка расчёта.
- После прогона локальный сервис остановлен; рабочее дерево не содержит незакоммиченных изменений.

# SHARKY V3 — текущий отчёт

Критическое исправление публикации: HTML-маршруты теперь имеют `Cache-Control: no-store, no-cache, must-revalidate`, поэтому Telegram WebView не удерживает старый build stamp. Проверено мобильным браузером и `curl`: `/play` отвечает `200 OK` с `no-store`. Cloudflare version `c5d98e16-5cf5-4c4c-a023-91af54ff4765`, commit `0a49e0f`.

Повторная проверка публичного HTML после обновления подтвердила stamp `0a49e0f` и отсутствие старого `db48566`.

Исправлен выбор тематических режимов: event-срезы теперь используют непересекающиеся группы каталога; добавлен тест, подтверждающий разные фактические `handId` для базовой, BB-defense и short-stack выдачи. Опубликована Cloudflare version `799771ac-44c9-4c26-98b6-56b68bdc019e`, commit `f59d07c`.

Прогресс тематических событий теперь считается по завершённым раздачам, сохраняется по недельному ключу в localStorage и выдаёт reward XP ровно при достижении цели. Cloudflare version `23847ce8-6df6-4da3-bda3-93acdb0c31d3`, commit `9d7fdd4`.

После достижения цели event-strip явно показывает локализованный статус завершения и подтверждение получения награды. Cloudflare version `49fd6286-f954-4404-99bf-e658531d510d`, commit `7dd2a57`.

Достижения получили reward XP и `collectionId`; добавлена коллекция Tournament trophy, а профиль показывает прогресс, награду и связь с коллекцией. Проверка `npm run check` успешна (55 файлов, 343 теста); commit `833c5de`, Cloudflare deploy успешен.

Игровой XP теперь сохраняется в localStorage и восстанавливается при следующем запуске; начисление за руку и reward события записываются единым total. Cloudflare version `7f321154-10be-4512-ad6d-62e003005c53`, commit `3c5617b`.

Чтение/запись XP вынесены в типизированные `readStoredXp`/`writeStoredXp`; добавлен тест повреждённых и отрицательных значений. Проверка: 55 файлов, 343 теста, production build и Cloudflare deploy успешны; commit `f91fbee`.

Дополнение: коммит `6f5cafc` добавил legal sizing slider для fallback-постфлопа. Cloudflare version `948d9be0-6223-4c9f-bdb6-0b1b155c040d` опубликована после полного check/build.

Дата: 2026-12-08

Исправления V3: для завершённого fallback postflop состояния всегда отображается `Next hand`; отсутствие EV или solver-ветви больше не оставляет игрока без перехода. Отображаемый board ограничен текущей улицей и визуально рендерится в центре SVG-стола с анимацией выдачи. Стол получил градиентное сукно и объёмный золотой rail. Для fallback postflop отображаются все легальные рассчитанные сайзинги bet/raise/all-in. Добавлены индивидуализированные лёгкие SVG-портреты соперников, реальные тематические срезы для режимов Академия/Дуэль/Rush/Экзамен и локализованная шкала XP с progressbar. `npm run check` — 55 файлов/343 теста; production build и Cloudflare deploy успешны. Последний Worker version `69e5769a-ecaf-4ff3-9fd5-c66fbd9c3a50`, commit `7eab407`. Остальные пункты находятся в очереди плана и не объявляются завершёнными без пользовательского доказательства.

После этого добавлена безопасная обратная связь Telegram HapticFeedback с navigator.vibrate fallback для действий за столом; `prefers-reduced-motion` сохраняется. Звуковые эффекты пока не подключены, поэтому пункт отмечен частично выполненным. Commit `ada7c59`; автоматические проверки после изменения пройдены.

Добавлен `preflopDifficulty.ts`: классификация fundamental/complex/borderline строится только из проверенных actionWeights, стека, позиции и сценария; выдача обычных тренировочных ситуаций теперь приоритизирует пограничные spots, а corrective-план остаётся строгим. Добавлены 3 unit-теста. `npm run check`: 56 файлов, 348 тестов, аудит локализации и пакета 10 000 ситуаций пройдены. Commit `8d60e92`.

Стабильная сборка после этого изменения опубликована на Cloudflare Worker `sharky-mini-app`: `https://sharky-mini-app.bondarchukandrey27.workers.dev/play`, version `f3d69dd0-c3b6-4472-860d-bbf0d4fc0101`. OpenNext build завершился успешно; загрузились 4 изменённых frontend-asset файла. Локальная проверка HTTPS из текущей среды не выполнилась из-за DNS-ограничения, поэтому доступность адреса следует подтвердить из браузера/Telegram.

Интеграция боссов расширена: профиль первого соперника получает bossId только после выполнения требований; число завершённых турниров сохраняется в localStorage, а за столом отображается локализованное испытание, условия разблокировки и текущий прогресс. Типы и 58 целевых тестов пройдены. Новая Cloudflare version `f43c4295-274c-4fed-a7b0-62ac512f39c6`, commit `7568666`.

Добавлен необязательный локальный звуковой слой Web Audio для действий за столом (action/success/warning/street). Он не использует сеть или внешние файлы, запускается только после пользовательского действия и отключается через `sharky-sound-enabled-v1=0`; игровой цикл не зависит от наличия AudioContext. TypeScript прошёл, Cloudflare version `dfb5cc7a-7c54-4ff9-a3af-9794aca34110`, commit `8cbd876`.

Повторная полная проверка после звукового слоя: 56 файлов, 348 тестов, 113 файлов локализации, пакет 10 000 ситуаций без дубликатов и invalid entries. Все проверки `npm run check` завершились успешно.

Портреты соперников получили контекстные выражения: спокойное, сосредоточенное во время хода, реакция на fold и улыбка победителя. Выражение не использует карты или скрытые параметры. TypeScript и 16 целевых тестов пройдены; Cloudflare version `83eb6ed5-aa18-404d-991b-26407859ad76`, commit `d15fc44`.

Исправлен custom sizing fallback: произвольный размер из слайдера больше не округляется к ближайшему preset. `fallbackActionFromSolver` теперь получает и валидирует выбранный amountTo, сохраняя правила минимального полного рейза и максимального стека. Добавлен регрессионный тест; 14 fallback-тестов прошли. Cloudflare version `afc2bfa9-691f-4198-852f-aac2ec9be44e`, commit `a821acf`.

Проведён мобильный E2E-прогон опубликованной версии через in-app browser: после reload загрузился MTT Trainer, переключение в Academy изменило активного босса и сценарий, за столом видны событие, прогресс босса, портреты и реальные кнопки Fold/Call/Raise; Fold завершил решение и показал XP-панель и конкретный Coach-комментарий. Повторный экран загрузил новую руку и обновил событие/стек. Скриншоты сохранены в журнале браузерной проверки; это ручной smoke-прогон, не полный 25-сценарный E2E.

Fallback KONOR теперь формирует локализованный контекстный комментарий из фактических карт героя, улицы, борда, выбранного действия и банка; при этом явно сообщает об отсутствии точного EV и не создаёт стратегических чисел. TypeScript и 19 целевых тестов прошли. Cloudflare version `3cdaf8fe-7a78-426f-a825-aed23cf270a9`, commit `6a4a5dd`.

Слайдер fallback-постфлопа расширен на весь диапазон легального полного рейза: от минимального raise до уровня непосредственно перед all-in; отдельная кнопка All-in сохранена. Это устраняет ограничение preset-диапазона 33–66% банка. TypeScript и 14 fallback-тестов прошли. Cloudflare version `d08d3864-ee1d-446f-8f76-02985ff88a36`, commit `4e59bca`.

Добавлен точный локальный Hold’em evaluator для fallback-showdown: перебор всех 5-карточных комбинаций из hole cards и board, категории straight/flush/full house/quads, wheel straight и split pot. При полном борде и известных картах результат winner сохраняется в fallback; при неполных данных результат не выдумывается. Добавлены 3 аналитических теста, всего 17 целевых тестов прошли. Cloudflare version `9061e548-a882-4305-b541-2423c6ba1090`, commit `1c9642a`.
## 2026-12-08 — multiway side-pot accounting

- Добавлена детерминированная функция `buildSidePots` в `src/lib/postflopBetting.ts`.
- Вклад folded-мест учитывается в сумме банка, но folded-места исключаются из eligibility; уровни взносов формируют main/side pots.
- Добавлен регрессионный тест для трёх уровней вкладов, all-in и folded игрока.
- Проверка: `npm run typecheck`; `npx vitest run src/lib/postflopBetting.test.ts src/lib/holdemEvaluator.test.ts` — 17/17 тестов.
- Cloudflare deploy: `sharky-mini-app`, версия `499a1fe5-3083-44f4-bf68-13765c6264bd`, адрес `https://sharky-mini-app.bondarchukandrey27.workers.dev/play`.

## 2026-12-08 — deterministic side-pot settlement

- Добавлен `settleSidePots`: распределяет каждый main/side pot только между переданными eligible-победителями и корректно делит split-pot.
- Слой ставок не вычисляет силу рук самостоятельно: победители должны приходить из evaluator, что исключает выдуманный showdown.
- Проверка: TypeScript и `postflopBetting.test.ts` — 15/15; полный `npm run check` — 57 файлов, 353 теста.
- Cloudflare deploy: версия `5f86c2c9-2117-40f3-927f-6b1623110d7c`.
- После уточнения комментария side-pot опубликована совпадающая сборка: версия `9549f636-e492-4fa5-ab6b-2acfc400d597`.

## 2026-12-08 — event-focused hand selection

- Тематические события больше не используют только циклические срезы каталога: `selectTournamentHand` фильтрует стабильные признаки hand ID (BB, короткий стек, поздние позиции/агрессия) и сохраняет детерминированный offset.
- Добавлен тест, проверяющий фактический фокус выдаваемых hand ID для BB Defense, Short Stack и Against Aggression.
- `mttTournaments.test.ts`: 7/7; production build и Cloudflare deploy успешны.
- Cloudflare version: `dea196b3-2338-4fe7-ab53-90f48d348e6d`.

## 2026-12-08 — multiway showdown evaluator

- Добавлен `determineMultiwayWinners`, который оценивает все hole-card пары на общей доске и возвращает полный список победителей/ничьих.
- Некорректные или неполные карты дают `null`, поэтому UI не получает выдуманного победителя.
- Тесты: multiway split, flush/pair, wheel и board-only tie — 4/4.
- Cloudflare version: `e8555b98-ace3-4aca-bccc-39a3a87b3c8d`.

## 2026-12-08 — side pots connected to showdown evaluator

- `settleSidePotsAtShowdown` теперь получает реальные карты участников и board, вызывает multiway evaluator и распределяет каждый pot только между фактическими eligible-победителями.
- Добавлен edge-case тест, где side pot имеет единственного eligible игрока после all-in.
- Проверка: 20/20 betting/evaluator тестов; production build и Cloudflare deploy успешны.
- Cloudflare version: `bdd0b193-fce0-4a0f-b7e6-962e43cc1a6a`.

## 2026-12-08 — legal custom sizing guard

- `fallbackActionFromSolver` теперь проверяет finite amount, stack cap, live wager и minimum raise перед созданием произвольного bet/raise.
- Нелегальные размеры больше не могут попасть в ledger через slider или внешнюю solver-ветку.
- Тесты fallback: 15/15, включая отрицательные/слишком большие и недостаточные raise sizes.
- Cloudflare version: `3603e6e2-9eae-454a-aacb-4e0dd2b69048`.

## 2026-12-08 — impossible-card validation

- Hold'em evaluator теперь проверяет корректность масти, длину card code и уникальность физических карт между всеми игроками и board.
- Duplicate-card showdown возвращает `null`, поэтому side-pot settlement не присуждает банк из невозможного состояния.
- Тесты evaluator/betting: 21/21; production build и Cloudflare deploy успешны.
- Cloudflare version: `6d1ec0bd-4cae-42d3-aea4-89fd495136d6`.

## 2026-12-08 — fallback board normalization

- `completeFallbackBoard` теперь удаляет повторяющиеся входные board-карты и дозаполняет runout только уникальными картами, исключая hole cards.
- Добавлен тест повреждённого board; 10 000 fallback trajectories продолжают проходить без повторов и нелегальных состояний.
- Fallback tests: 16/16; TypeScript, production build и Cloudflare deploy успешны.
- Cloudflare version: `ff5b00e0-9e3a-43df-8369-74c3b1eb3cf4`.

## 2026-12-08 — visible multiway pot breakdown

- MTT Trainer теперь показывает пользователю основной и побочные банки после all-in-сценария: размер в BB и список eligible-позиций.
- Отображение не раскрывает скрытые карты и не утверждает победителя без evaluator; это прозрачный ledger, а не выдуманная оценка.
- TypeScript и betting/fallback tests: 32/32; Cloudflare deploy успешен.
- Cloudflare version: `70e579b3-7d6f-40ab-9358-8e547b05e36a`.

## 2026-12-08 — full regression after multiway UI

- Полный `npm run check`: 57 test files, 360 тестов, localization audit 114 файлов.
- Префлоп-пак: 10 000 уникальных ID и strategic spots, invalid 0.
- MTT simulation: 10 000 детерминированных полных префлоп-траекторий без invalid cards/stacks.
- Side-pot/betting/fallback и multiway evaluator покрыты отдельными тестами; deployed UI совпадает с проверенным коммитом `57ba0f8`.
- Добавлена отдельная проверка chip conservation: сумма payouts multiway точно равна сумме всех pots.

## 2026-12-08 — live side-pot ledger on table

- `TableDiagram` получил локализованный ledger основного и побочных банков прямо в центре стола: сумма, номер банка и eligible-позиции видны до завершения showdown.
- `MttTrainer` передаёт рассчитанные `buildSidePots` в таблицу; существующий postflop и payout evaluator не изменены.
- Полный `npm run check`: 57 test files, 360 tests, localization audit passed, preflop pack audit passed (10,000/10,000 unique, invalid 0).
- Коммит: `58f1bf4`.
- Повторная production/OpenNext сборка в текущем Windows sandbox остановлена: OpenNext выдаёт `ERR_UNSUPPORTED_DIR_IMPORT` из временного sandbox-пути. Предыдущая стабильная Cloudflare-версия сохранена; новый deploy не выполнялся без валидного артефакта.

## 2026-12-08 — Cloudflare redeploy after external build

- Повторная сборка вне sandbox успешно завершена: Next.js compiled, 11 routes, OpenNext worker generated.
- Cloudflare Worker `sharky-mini-app` обновлён; version ID: `1cda9e38-6a9e-426f-ad5c-05c85e0448fc`.
- Проверка опубликованного `/play`: HTTP 200, HTML содержит Next assets и SHARKY.
- Постоянный адрес: `https://sharky-mini-app.bondarchukandrey27.workers.dev/play`.

## 2026-12-08 — ungraded legal multiway actions

- Interactive MTT engine now hands a multiway spot to Hero before the unsupported-chart guard, so legal Fold/Check/Call/Raise controls remain available instead of ending the hand immediately.
- Synthetic multiway decision is explicitly marked `strategyAvailable: false`; no EV, frequency, error category or grade is recorded. The UI explains that the action is legal but not chart-graded.
- Added regression coverage for decision availability and actual Hero continuation; `npm run check`: 57 files / 362 tests passed.
- Cloudflare version: `76e8777e-97da-4731-ab00-49369fad759a`; `/play` returned HTTP 200 with Next assets.

## 2026-12-08 — multiway continuation fallback

- Interactive multiway branches now continue through opponent responses with an explicitly ungraded fallback policy: no verified raise sizing is invented; opponents use only legal fold/call continuation weights and the branch can reach a terminal state.
- Automatic 10,000-hand simulator behavior remains unchanged: unsupported multiway spots are still rejected in the batch acceptance path.
- Targeted MTT suite: 54/54; full check: 57 files / 362 tests passed.
- Cloudflare version: `66dfc0ee-3292-48ef-94d1-89179408740e` (code commit `a448208`).

## 2026-12-08 — ungraded multiway KONOR UX

- KONOR no longer sends an AI request or derives a rating from zero-frequency weights for an unverified multiway decision.
- The panel shows a localized Ukrainian/English explanation that the action is legal but not graded; frequency and EV rows stay hidden.
- TypeScript and targeted tests: 57/57 passed; Cloudflare production build succeeded.
- Cloudflare version: `1a686a67-ef16-4b75-9bc4-bb92585146a4` (code commit `16ca1b9`).

## 2026-12-08 — terminal tournament deck

- `nextTournamentCursor` no longer wraps with modulo after the last catalog hand.
- `selectTournamentHand` returns `null` at the terminal cursor, and MTT Trainer shows a localized completion message instead of silently replaying hand one or falling back to a random deal.
- Added catalog exhaustion regression coverage; full check: 57 files / 362 tests passed.
- Cloudflare version: `2040e20f-1491-48f4-a7d2-1528737eb7ce` (code commit `551fbe6`).

## 2026-12-08 — event deck terminal state

- Thematic MTT modes now calculate exhaustion against their filtered event deck, not the full catalog size.
- When an event deck ends, the trainer reports completion instead of falling through to an unrelated random Full Hand.
- Added event-deck count coverage; full check: 57 files / 362 tests passed.
- Cloudflare version: `566363b8-e2ef-4c9e-8522-938f032c6e4b` (code commit `7924205`).

## 2026-12-08 — explicit event cycle reset

- Terminal tournament/event errors now show their actual localized cause instead of the generic range-loading message.
- The user can explicitly start a new tournament cycle; the cursor is reset only after that deliberate action, so normal completion never repeats silently.
- TypeScript, full check and localization audit passed (57 files / 362 tests).
- Cloudflare version: `5b6b8602-d5d4-4873-8a8e-83d53367d739` (code commit `64a5afd`).

## 2026-12-08 — custom preflop sizing

- MTT Trainer now exposes a preflop raise-size slider from the legal minimum to the hero's all-in cap.
- Engine validates minimum raise, current live wager, finite target and stack cap; short all-in remains legal.
- The custom size changes the game ledger only; no unsupported EV/frequency is invented.
- Full check: 57 files / 363 tests passed; Cloudflare version `7658a16c-a4f7-4282-ad2c-31cfa6f14432` (code commit `d4dcc20`).

## 2026-12-08 — verified multiway payout display

- MTT Trainer now passes the actual showdown board and seat cards into `settleSidePotsAtShowdown` after an all-in hand.
- Completed hands show each confirmed main/side-pot winner and exact fractional share; incomplete or invalid inputs remain explicitly unresolved.
- No payout is inferred from a chart or AI response; evaluator remains the only source of winner data.
- Full check: 57 files / 363 tests passed. Cloudflare version `940138c0-371f-402b-a813-cf59535ea3eb` (code commit `c742721`).

## 2026-12-08 — legal minimum raise regression and stable deployment

- Added a regression test proving that a custom preflop target below the legal minimum is rejected without mutating the hero stack or silently advancing the hand.
- Full quality gate passed: TypeScript, 57 test files / 364 tests, localization audit (114 files), and preflop-pack audit (10,000 unique IDs and strategic spots, 0 invalid).
- Cloudflare production build succeeded. Bundle upload: 5,195.30 KiB (1,053.64 KiB gzip); worker startup 87 ms.
- Published version: `9785ff3b-82b2-46b6-bc99-955e910d4c69` (code commit `610b965`).

## 2026-12-08 — interactive multiway continuation

- Added an explicit `allowMultiway` setup flag. The live MTT table now keeps legal multiway preflop branches alive; unsupported batch/chart generation remains heads-up-only and cannot accidentally report invented strategy frequencies or EV.
- Multiway bot actions use the existing legal fallback (fold/call only where no verified chart exists), preserving action history and allowing the side-pot ledger to reach an all-in terminal state.
- Added regression coverage for a third participant acting in the interactive table without an `unsupported-range` dead-end.
- Full check: 57 files / 365 tests passed; localization and 10,000-situation audits passed.
- Cloudflare production build succeeded. Published version: `66629dbd-5b25-4e6f-aecf-6f4026393578` (code commit `0b06a61`).

## 2026-12-08 — main-pot payout visibility

- The completed-hand panel now renders pot breakdown and confirmed evaluator payouts for every all-in pot, including a single main pot; side-pot-only visibility is no longer required.
- TypeScript and targeted payout/multiway tests passed: 73 tests across the two affected suites.
- Cloudflare production build succeeded. Published version: `3977279c-a965-427f-86ad-718371bced64` (code commit `a967c74`).

## 2026-12-08 — multiway trajectory verification

- Added a deterministic 1,000-hand interactive simulation covering real hero/bot turns, multiway participation, stack conservation, and termination guards.
- All 1,000 trajectories completed; multiway states were observed; no negative stacks or 200-step loops occurred.
- Full check: 57 files / 366 tests passed; localization and preflop-pack audits passed.
- Cloudflare production build succeeded. Published version: `8cbb597a-6fbb-4405-8124-0b47f9bdb1dc` (code commit `a825721`).

## 2026-12-08 — verified multiway run in production build

- The 1,000-trajectory test is included in the main quality gate rather than only a targeted run.
- Final quality gate: 57 files / 366 tests passed, including the 1,000 interactive multiway trajectory simulation.
- The published build remains the tested code path; no runtime-only shortcut or synthetic statistics were used.

## 2026-12-08 — multiway postflop fallback engine

- Added a generic N-player postflop fallback engine on top of the existing legal betting ledger: check/fold/call/bet/raise/all-in, street transitions, uncalled-chip refunds, side-pot construction, and evaluator-based showdown payouts.
- Verified a three-player check-through across flop/turn/river and a river short-stack side-pot settlement. Payout totals are conserved; no strategy frequencies or EV are fabricated.
- Full check: 58 files / 368 tests passed; localization and 10,000-situation audits passed.
- Cloudflare production build succeeded. Published version: `081a5517-09e0-4b01-a810-28bdfd2f0cac` (code commit `1be4314`).
- Limitation remains explicit: this engine is not yet wired into the main MTT Trainer postflop UI and has no solver-backed multiway EV.

## 2026-12-08 — multiway postflop trainer integration

- Completed multiway preflop hands with three or more active players now open the new postflop fallback panel in MTT Trainer instead of ending immediately.
- The panel reveals the generated legal board street by street, offers the actual legal action set to Hero, advances virtual opponents through legal check/call/fold responses, and displays evaluator-confirmed main/side-pot payouts.
- The panel explicitly labels exact EV as unavailable for this educational fallback; no solver frequency is used for grading.
- Multiway state is reset on every new deal to prevent payout or board leakage between hands.
- Full check: 58 files / 368 tests passed; localization and 10,000-situation audits passed.
- Cloudflare production build succeeded. Published version: `8461ee3f-6ed6-4b26-97ec-00e08656bec7` (code commit `8e340f0`).

## 2026-12-08 — profile-driven multiway bot responses

- Multiway postflop bot turns now consult the existing observed opponent profile, current street, stack and facing price. Aggressive profiles may select a legal bet/raise/all-in; passive profiles prefer check/call/fold.
- The response path never reads Hero's hidden cards and never creates strategy frequencies or EV.
- Full check: 58 files / 368 tests passed; Cloudflare production build succeeded.
- Published version: `2652e723-38cb-433a-8b14-1933364f9a56` (code commit `7f19179`).

## 2026-12-08 — multiway startup guard

- Multiway postflop starts only for a genuine `preflop-complete` or `all-in` hand with at least three non-folded participants who actually entered the pot.
- Walks and other early terminal states no longer open a phantom board or postflop panel.
- Full quality gate: 58 files / 368 tests passed.
- Published version: `4525b830-1629-4acd-8676-3e44051c590d` (code commit `d1cb467`).

## 2026-12-08 — finalization race guard

- The hand finalizer now independently detects a real multiway preflop completion before the asynchronous postflop state is mounted, preventing React effect ordering from skipping the interactive panel.
- Targeted multiway tests: 60 passed; full quality gate: 58 files / 368 tests passed.
- Published version: `57c7a5d3-2bf9-4295-95f2-817f52abbbfa` (code commit `78473a3`).

## 2026-12-08 — immediate multiway all-in settlement

- If every postflop participant is already all-in, the multiway session now settles immediately instead of exposing an actionless panel.
- Evaluator-based showdown and main/side-pot payout conservation remain the only source of the result.
- Full quality gate: 58 files / 369 tests passed.
- Published version: `024f1934-dfb1-4873-8776-2602e269c65a` (code commit `8631fd3`).

## 2026-12-08 — multiway bot pacing

- Added a paced effect for bot-first multiway postflop states. Bots now act automatically until Hero's turn or a terminal payout, using the same profile/price-aware legal response policy as Hero-driven branches.
- Full quality gate: 58 files / 369 tests passed.
- Published version: `0e3a9f41-0f28-4816-ba21-9c21863f9a83` (code commit `9be48e6`).

## 2026-12-08 — published mobile smoke test

- Проверена опубликованная Cloudflare-сборка на мобильном viewport через игровой интерфейс.
- После Fold приложение автоматически завершает текущую руку и выдаёт следующую; экран не застревает при отсутствии EV.
- Проверено, что следующая ситуация меняет позицию, карты и состояние стола (в тесте после BB K♠4♥ появилась новая рука с UTG+2 к действию), то есть UI не зациклен на демонстрационном AJs-сценарии.
- На экране видны динамические позиции, стеки, pot и режимы Academy/Career/Duel/Poker Rush/Exam; локализация переключается между English и Українська.
- Ограничение: это smoke-проверка опубликованного URL, не замена полному Telegram WebView E2E и не подтверждение solver-backed постфлоп-частот.

## 2026-12-08 — multiway side-pot action correctness

- Исправлен порядок первого постфлоп-актора: `firstPlayer` теперь реально определяет, кому передаётся действие, с корректным обходом стола.
- Наличие одного короткого all-in больше не завершает улицу преждевременно: оставшиеся игроки продолжают легально разыгрывать побочный банк.
- Добавлены регрессионные тесты на порядок действия и продолжение улицы после all-in; targeted suite: 79 тестов, TypeScript без ошибок.
- Проверенный код опубликован на Cloudflare: version `f66c788d-f708-4bbc-860e-0b6b03ea3f58`, Worker `sharky-mini-app`.
- В этой среде прямой DNS-запрос к workers.dev не прошёл, поэтому удалённая проверка URL подтверждена результатом Wrangler deploy; повторная проверка HTTPS из Telegram остаётся обязательной.

## 2026-12-08 — arbitrary multiway postflop sizing

- В multiway fallback добавлен мобильный слайдер произвольного полного bet/raise в разрешённом интервале; кнопки fold/check/call/all-in и готовые сайзинги сохранены.
- Слайдер формирует действие из фактического стека и текущей улицы, а движок повторно проверяет легальность и full-raise.
- Добавлен тест на произвольный легальный размер; targeted suite: 6 multiway fallback тестов, TypeScript без ошибок.
- Сборка с sizing slider опубликована на Cloudflare: version `1551abf3-1767-4020-9f71-ddb56d6e9173`.
- Полный quality gate после публикации: 58 файлов / 372 теста passed; TypeScript, localization audit и preflop-pack audit успешны.

## 2026-12-08 — deterministic opponent portrait traits

- Портретные признаки 30 соперников вынесены в тестируемый модуль: форма лица, четыре варианта причёски, кожа, одежда, возрастная группа, аксессуары и борода.
- Визуальная реакция fold/active/winner сохранена; скрытая сила руки и архетип не кодируются в портрете.
- Проверка пула: стабильность признаков, три формы лица и минимум 24 уникальных визуальных профиля; TypeScript без ошибок.
- Портретный пакет опубликован на Cloudflare: version `e7fa984d-80c9-4acc-bfbe-506bfcc1eea2`.
- Мобильная browser-проверка после принудительного reload показала `SHARKY · df70c7b · 2026-12-08`; предыдущий `d1cb467` был локальным кэшем WebView. На актуальном экране видны новые карты, стеки и динамические preflop-действия.
- Повторный полный quality gate после портретных изменений: 59 файлов / 373 теста passed; localization audit: 116 файлов; preflop-pack audit: 10000 уникальных ID и strategic spots, invalid 0.

## 2026-12-08 — concrete algorithmic postflop coaching

- Fallback KONOR теперь использует фактические карты Hero, текущий борд, классификацию текстуры, pot, цену колла и требуемую equity при наявності ціни.
- Точный EV по fallback-ветке по-прежнему явно обозначается как недоступный; числовые solver-значения не выдумываются.
- TypeScript и targeted postflop tests: 21 тест успешен.
- Обновление KONOR опубликовано на Cloudflare: version `1d47ce71-cabb-4689-9e08-cd68c1597eeb`.

## 2026-12-08 — explicit preflop all-in control

- В основной preflop панели добавлена отдельная кнопка All-in; она отправляет фактический максимальный legal raise target, а не отдельную выдуманную стратегическую категорию.
- Existing slider и Raise сохранены; действие остаётся корректным raise/all-in по правилам движка.
- TypeScript и 74 targeted MTT/assessment теста успешны.
- Публичная сборка с explicit All-in опубликована на Cloudflare: version `6c9178d5-2873-461e-b9e0-9dc0549d635f`.

## 2026-12-08 — mode-specific tournament profiles

- Режимы Academy, Poker Rush, Duel и Exam получили реальные стековые ограничения в setup игрового движка; Academy/Rush используют 6-max, остальные сохраняют поддерживаемые позиции и собственные стеки.
- Профили применяются при фактической раздаче и перемешиваются движком, поэтому влияют на pot odds, короткие all-in ветви и доступные решения.
- TypeScript и targeted MTT/multiway suite: 64 теста успешно.
- Production build завершён успешно: `/play` 53.3 kB, First Load JS 186 kB; OpenNext bundle 5208.31 KiB (gzip 1056.35 KiB), Worker startup 113 ms.
- После quality gate опубликовано на Cloudflare Worker `sharky-mini-app`: version `94b0ec14-7d18-4f27-9710-776e2d8cb23c`, URL `https://sharky-mini-app.bondarchukandrey27.workers.dev/play`.

## 2026-12-08 — centralized training mode rules

- Режимные правила вынесены в `src/lib/trainingModes.ts`: единый источник для числа мест, стартового стека, события и видимости тренера.
- Добавлены 2 unit-теста на различия режимов и корректную длину stack overrides.
- После 66 targeted-тестов и production/OpenNext build новая сборка опубликована: Cloudflare version `f43311b4-99fb-4d9f-8221-c4266e2049de`; Worker startup 112 ms; bundle 5208.61 KiB (gzip 1056.72 KiB).
- Полный Vitest quality gate после рефакторинга: 60 файлов / 375 тестов passed (включая 10,000 heads-up и 1,000 multiway траекторий).

## 2026-12-08 — mode switch mobile regression

- Исправлен реальный UI-дефект: PlayPage не размонтирует MttTrainer при смене режима, поэтому прежняя рука и число мест оставались активными. Теперь смена режима сбрасывает текущую руку, solver/fallback-состояние и курсор выдачи, после чего создаётся новая раздача с актуальным профилем.
- Browser smoke на опубликованном URL с cache-bust: Career → Academy показал `6-max` и 6 игроков; затем Academy → Poker Rush также выдал новую 6-max раздачу. Build stamp: `9d67f6e`.
- Targeted suite: 60 MTT/training-mode тестов passed; TypeScript без ошибок.
- Публикация Cloudflare: version `406a1b8d-2bf7-464d-ac95-8caa5b040f80`, Worker startup 87 ms.

## 2026-12-08 — mode-specific event selection

- Исправлен выбор события: активное событие теперь берётся из выбранного режима, а не только из недельной ротации. Academy закрепляет BB Defense, Duel — Against Aggression, Poker Rush — Short Stack Sprint, Exam — Final Table Focus; Career использует текущую недельную ротацию.
- Прогресс и награда события также читаются/записываются для выбранного режима, поэтому UI и фактическая выдача ситуаций синхронизированы.
- TypeScript и targeted suite: 61 тест успешен.
- Опубликовано на Cloudflare: version `dc4a7a80-3544-4c02-a671-b1466241877b`, Worker startup 106 ms.
- Повторная mobile browser-проверка с cache-bust `3428350`: после переключения Career → Academy интерфейс фактически показал `BB Defense Week`, цель `0/8`, 6-max и новую раздачу. Старый `Against Aggression` был кэшированным состоянием предыдущего режима.
- Полный `npm run check`: TypeScript, 60 файлов / 375 тестов, локализация (117 файлов) и аудит префлоп-пака прошли. Пак: 10,000 уникальных ID и strategic spots, invalid 0, 268 chart refs.

## 2026-12-08 — XP checkpoint for unrated hands

- После завершённой руки без проверенной стратегии/EV теперь отображается шкала XP с текущим рангом, прогрессом и `+0 XP`; отсутствие награды не выглядит как зависание или пропавший интерфейс.
- Для обычных оценённых решений прежняя анимированная шкала и начисление XP сохранены.
- Targeted suite: 63 теста passed, TypeScript без ошибок.
- Опубликовано на Cloudflare: version `694ac447-788d-4254-8b09-f81660e4f3ef`, Worker startup 122 ms.

## 2026-12-08 — XP visibility after unrated completion

- Browser-facing completion path без verdict теперь также показывает `XpGain` checkpoint с `+0 XP`; это сохраняет видимый ранг/дистанцию до следующего уровня даже при отсутствии подтверждённой оценки.
- Оценённые руки не изменили прежнюю формулу XP и анимацию.
- TypeScript и targeted suite: 63 теста прошли.
- Cloudflare deployment: version `694ac447-788d-4254-8b09-f81660e4f3ef`.

## 2026-12-08 — richer opponent portraits

- SVG-портреты 30 соперников получили дополнительные человеческие детали: индивидуальный цвет глаз, белки и зрачки, брови, нос, шея, причёска, аксессуары и реакция стола.
- Визуальные признаки остаются детерминированными и не кодируют архетип, скрытые карты или силу руки.
- Avatar/training-mode targeted tests: 3 passed; TypeScript без ошибок.
- Production/OpenNext build и Cloudflare deploy прошли: version `30ff8109-0038-43ea-96c3-31039154e6c0`, Worker startup 88 ms, `/play` 53.4 kB.

## 2026-12-08 — реальный heads-up Duel и публикация исправления

- Исправлен источник расхождения режима Duel: 10,000-ситуационный префлоп-пак больше не подменяет live heads-up engine, а отсутствие каталога 2-max не приводит к ложному сообщению «deck complete».
- Для 2 игроков добавлена корректная конфигурация BTN/BB: BTN постит малый блайнд, BB — большой; стековый профиль 25 BB, уникальные карты и легальные действия строятся игровым движком.
- Устранены stale async hand updates при смене режима и размера стола: старый запрос выдачи не может перезаписать новую раздачу.
- Фактическая браузерная проверка опубликованного `/play`: после нажатия Duel UI показывает `2-max`, `Table with 2 players, hero BTN`, конкретную руку `K♦ 9♠`, `BTN to act`, pot 2.5 BB и кнопки Fold/Call/Raise/All-in. Ложный `8-max`/`deck complete` больше не наблюдается.
- Targeted suite: 61 тест passed; TypeScript без ошибок. Production/OpenNext build завершён.
- Cloudflare deployment: version `64981c95-a6df-4b9a-89d0-7a60bbae37b3`; постоянный URL: https://sharky-mini-app.bondarchukandrey27.workers.dev/play

## 2026-12-08 — multiway payout ledger integration

- После showdown или uncontested fold рассчитанные payouts теперь зачисляются обратно в `stack`; `committed`, `streetCommitted` и `pot` очищаются перед переходом к следующей раздаче.
- Добавлена проверка сохранения общего chip ledger; payout не применяется при неполной/недостоверной карте или неполной сумме.
- Targeted suite: 22 теста multiway betting/fallback passed; TypeScript без ошибок.
- Cloudflare deployment: version `497fb74b-b14c-416f-aa91-2f671d8e5360`, Worker startup 96 ms.

## 2026-12-08 — финальный quality gate после payout

- Полный `npm run check`: TypeScript, 61 test files / 376 tests, localization audit (117 files) и preflop-pack audit прошли.
- Engine evidence: 10,000 deterministic full preflop trajectories, 1,000 interactive legal multiway trajectories, 0 invalid preflop-pack records.
- В текущей shell-сессии DNS-резолв внешнего Worker был временно недоступен; публикация Wrangler завершилась успешно, а опубликованный URL ранее подтверждён через браузерный smoke.

## 2026-12-08 — payout display in mobile table

- В multiway panel завершённый банк теперь показывает фактическую сумму распределённого pot до обнуления ledger (`bank distributed` / `банк розподілено`), поэтому пользователю не показывается misleading `0.0 BB`.
- TypeScript и multiway fallback tests прошли; Cloudflare deployment `f30620d4-35b2-4dbc-ac25-62e0163af185`.

## 2026-12-08 — exploratory multiway raise branches

- Unsupported multiway decisions теперь сохраняют небольшую exploratory raise-ветвь, благодаря чему реальные live-траектории могут достигать re-raise/all-in узлов вместо искусственного fold/call-only завершения.
- Ветка явно остаётся `strategyAvailable=false`: она не выдаётся за GTO, не получает EV и не используется для штрафа пользователя.
- Добавлен воспроизводимый тест, подтверждающий фактический multiway raise.
- Cloudflare deployment: version `d3ed001f-610c-4a6c-972c-20444e1d3b80`, Worker startup 164 ms.

## 2026-12-08 — uncharted Hero nodes stay playable

- Deep re-raise nodes without an exported chart now receive the same explicit ungraded exploratory model as multiway nodes instead of returning `null` and leaving `toAct` stuck.
- The deterministic 10,000-trajectory test returned to 10,000/10,000 completed hands; the full `mttHandSim` suite is 59/59.
- Cloudflare deployment: version `62a896d5-b4de-4479-9342-ed1c115fb6d2`.

## 2026-12-08 — post-fix full quality gate

- Full `npm run check` passed: 61 test files / 377 tests, TypeScript, localization audit (117 files) and 10,000-record preflop audit.
- MTT engine: 10,000/10,000 deterministic full preflop trajectories and 1,000 interactive multiway trajectories completed without invalid stacks/cards.

## 2026-12-08 — fallback runout integrity

- `startFallbackPostflop` now normalizes any short or duplicated board at the engine boundary and excludes both players' hole cards from generated runout cards.
- 17 postflop fallback tests passed, including 10,000 deterministic postflop trajectories and collision checks.
- Cloudflare deployment: version `4db3b773-d048-4a0a-8d82-97413e98cc26`, Worker startup 188 ms.

## 2026-12-08 — concrete postflop KONOR context

- Automatic KONOR requests from `MttTrainer` now send the actual solver/fallback street and visible board cards instead of hardcoded `preflop`.
- This lets the algorithmic fallback and Groq explanation distinguish flop/turn/river context while preserving unavailable-EV honesty.
- Targeted API/postflop tests: 20 passed; TypeScript passed.
- Cloudflare deployment: version `14923875-1204-4dda-8a83-aa843d2db027`, Worker startup 105 ms.

## 2026-12-08 — board-texture fallback coaching

- Algorithmic KONOR fallback now derives and names the supplied board texture (dry, dynamic, paired, monotone, flush-draw, straight-draw) and adds a bounded strategic cue; it does not invent EV, frequencies or hidden ranges.
- Route fallback tests passed with concrete board, price-of-call, texture and unavailable-EV assertions.
- Cloudflare deployment: version `633c3a40-16d1-462d-a4d9-1e4bdd39dd60`, Worker startup 89 ms.

## 2026-12-08 — исправление украинских подписей игрового контекста

- В `MttTrainer` сценарий и effective-stack теперь проходят через централизованный переводчик: украинский интерфейс показывает «відкриття», «проти 3-бету», «ефективно» и «Олл-ін» вместо сырых английских строк.
- Реальная mobile smoke-проверка опубликованной версии подтвердила рабочий Duel: 2 игрока, BTN/BB, 20 BB effective, легальные Fold/Call/Raise/All-in действия; переключение English → Українська работает без перезагрузки.
- Проверки после изменения: route tests 3/3, TypeScript без ошибок. Полный `npm run check` ранее прошёл (61 файл / 377 тестов); перед публикацией этой локализационной правки требуется новый Cloudflare deploy.
- Публикация выполнена после проверки сборки: Cloudflare Worker version `742c2a4a-c3fb-4dee-b4db-1c3a9fae1db8`, startup 179 ms. Свежая вкладка с cache-busting показала `SHARKY build 02622f6`.
- Финальный `npm run check` после изменения: 61 test files / 378 tests passed, TypeScript без ошибок, localization audit 117 файлов, preflop pack 10,000 / 10,000 уникальных стратегических ситуаций, invalid 0.

## 2026-12-08 — локализация XP и рангов

- XP-панель после завершения руки и профиль теперь переводят ранги через общий i18n (`FISH`, `OCTOPUS`, `DOLPHIN`, `BARRACUDA`, `SHARK`), поэтому украинский интерфейс не показывает внутренние англоязычные коды.
- Targeted tests: 6/6; TypeScript без ошибок.
- Cloudflare deployment: version `5aa5d6a0-5a32-4a03-9463-4a04eb2c8b5c`, Worker startup 87 ms.

## 2026-12-08 — постфлоп-реакции виртуальных соперников

- Fallback-соперник теперь учитывает только собственные закрытые карты: пару, старшие карты, suited/connected признаки и готовую комбинацию на завершённой доске. Карты героя не читаются.
- Сигнал ограничен и добавляется к стилевому профилю, поэтому это образовательная поведенческая модель, а не solver/GTO.
- Тесты: `mttPostflopFallback` 18/18, TypeScript без ошибок.
- Cloudflare deployment: version `01764852-1b5d-4d24-ab26-ccdca93a1018`, Worker startup 94 ms.

## 2026-12-08 — неповторение корректирующих ситуаций

- Каждая успешно выданная префлоп-ситуация теперь сразу добавляется в персональный `dealt`-набор, включая назначенные корректирующие руки. Список сохраняется в localStorage пользователя.
- Это закрывает сценарий, при котором незавершённая корректирующая серия могла после перезапуска снова выбрать ту же стратегическую ситуацию.
- Targeted tests: preflop/adaptive 9/9, TypeScript без ошибок.
- Cloudflare deployment: version `3ea70bed-fd7a-4ef0-aeca-f540c8251a6c`, Worker startup 173 ms.

## 2026-12-08 — визуальное обновление стола

- Основной экран получил насыщенный изумрудно-синий фон с мягкими градиентами; карточные поверхности получили объёмный градиент, контур и более читаемую тень.
- Добавлен умеренный drop-shadow для стола без изменения SVG-геометрии, ставок или состояния движка. Это сохраняет производительность и текущие анимации.
- Cloudflare build/deploy успешно прошёл: version `40e17032-30bc-4c01-a272-410e5c0d9589`, Worker startup 91 ms.

## 2026-12-08 — проверяемость локальной production-сборки

- Добавлена команда `npm run verify:next-build`, которая проверяет фактическое наличие `.next`-артефактов Play, Profile и KONOR API, а не только вывод оболочки.
- На текущем рабочем дереве проверено: `ok: true`, buildId `cI3WbHA2hdzVUZx28ua5M`, 4 server-артефакта, 185825 байт.
- Наблюдаемое зависание `npm run build` связано с оболочкой Windows после генерации артефактов; отдельная проверка подтверждает завершённую сборку, а Cloudflare/OpenNext build остаётся зелёным.

## 2026-12-08 — split-pot payout verification

- Добавлен интеграционный тест multiway showdown с тремя all-in игроками: два игрока делят основной банк, третий не получает выплату.
- Проверены payout shares, обнуление `pot`/`committed` и сохранение полного chip ledger.
- `multiwayPostflopFallback`: 7/7 тестов.

## 2026-12-08 — полный регрессионный прогон после payout/XP

- `npm run check`: 61 test files / 380 tests passed.
- 10,000 MTT trajectories, 1,000 interactive multiway trajectories, localization audit (117 файлов) и preflop pack audit (10,000 unique, invalid 0) прошли.

## 2026-12-08 — тематические события влияют на выдачу

- `prioritizeForTrainingEvent` добавляет проверяемый event-aware порядок поверх общего difficult-first сортирования: BB Defense, Short Stack, Against Aggression и Final Table Focus выбирают релевантные сценарии первыми.
- При отсутствии совпадений полный пакет сохраняется, поэтому событие не блокирует тренировку и не меняет математические веса.
- Targeted tests: 4/4; TypeScript и Cloudflare/OpenNext build прошли.
- Cloudflare deployment: version `5de8bf68-72f2-4871-91b6-fe6d5493b898`, Worker startup 170 ms.

## 2026-12-08 — честный прогресс тематических событий

- Прогресс/награда события теперь увеличиваются только для ситуации, совпадающей с темой события; обычные unrelated-раздачи больше не засчитываются.
- Добавлены проверки соответствия `matchesTrainingEvent` для BB defense и short-stack.
- Targeted tests: 4/4; TypeScript и Cloudflare/OpenNext build прошли.
- Cloudflare deployment: version `0a30e260-df9e-4c22-8d94-d67cb3fbab6d`, Worker startup 186 ms.

## 2026-12-08 — XP по подтверждённому качеству решения

- `MttTrainer` теперь использует общий `xpForDecision` вместо фиксированной награды `12/7/3`.
- Учитываются grade, частота смешанной стратегии и подтверждённая потеря EV; при недоступной оценке начисляется `0 XP`, а не выдуманная награда.
- Targeted tests: 19/19, TypeScript без ошибок.
- Cloudflare deployment: version `7bf954bd-97b9-4dd2-af52-97c3626c203e`, Worker startup 101 ms.

## 2026-12-08 — полный quality gate после визуальных изменений

- `npm run check`: 61 test files / 379 tests passed.
- TypeScript, localization audit (117 файлов) и аудит префлоп-пака (10,000 уникальных стратегических ситуаций, invalid 0) прошли.

## 2026-12-08 — повторная верификация multiway и событий

- `npm run check`: 61 test files / 381 tests passed; localization audit passed; preflop pack audit: 10,000 unique strategic spots, invalid 0.
- Multiway payout tests подтверждают settlement для side-pot, split-pot, all-in и сохранение chip ledger.
- Тематические события приоритизируют релевантные ситуации, а прогресс начисляется только при совпадении темы.
- Полный мобильный Telegram E2E и художественная проверка 30 портретов остаются Partial и не объявляются завершёнными.
- Стабильная сборка опубликована на Cloudflare Worker: version `a4997c62-92de-4876-bec1-ed6ec4decec7`, `/play` и пакет `/mtt-preflop-v1/index.json` ответили HTTP 200.
- В интерфейс событий добавлена доступная шкала прогресса (`progress`), показывающая фактическое выполнение цели без изменения механики начисления награды. Новая Cloudflare version: `2a08591e-4d22-4f41-a92a-a84e558b7127`.
- Добавлена пользовательская настройка «Table sounds / Звуки столу»: локальные игровые сигналы можно отключить, предпочтение сохраняется в localStorage и не влияет на ход раздачи. Проверены TypeScript и i18n-тесты (4/4). Cloudflare version: `e2fd5a46-9846-4ddf-98b9-0f755632e94e`.
- По текущему чек-листу V3: 24 пункта отмечены Completed, 10 — Partial, 0 — Not started. Эти числа относятся к агрегированным пунктам плана, а не означают завершение всех 100 исходных требований.
- Портреты соперников теперь получают короткую реакцию при фактических fold/raise/all-in действиях; реакция уважает `prefers-reduced-motion`. Avatar/intelligent-opponent tests: 9/9. Cloudflare version: `4e36f3e2-e440-4e2d-86b0-7f385948d3e4`.
- Логику выбора реакции вынесено в чистую функцию `avatarReactionForAction`; добавлены 2 интеграционных проверки (fold/raise/all-in, приоритет победы/активного игрока). Cloudflare version: `74b72b78-9d62-4ff3-a49d-b170a2e3115b`.
- В betting ledger добавлена read-only валидация инвариантов (уникальные места, неотрицательные fractional BB, согласованность `pot`/`committed`, положительный full raise); postflop/multiway tests: 24/24. Cloudflare version: `4d3b8909-4e1d-4c44-af28-d46a4b36c180`.
- Полный регрессионный прогон после новых изменений: 62 test files / 384 tests passed, localization audit 117 файлов, preflop pack 10,000 уникальных стратегических spots / invalid 0; MTT simulation включает 10,000 полных траекторий и 1,000 интерактивных multiway-траекторий.
- Добавлен одноразовый локализованный onboarding перед первой раздачей: кратко объясняет роль KONOR, XP и тематических подій и запускает игру одной кнопкой; состояние сохраняется в localStorage. TypeScript и targeted tests: 6/6. Cloudflare version: `d6871783-eab9-4277-985f-3fbae34735b8`.
- Исправлена проверяемость версии: после очистки временного `.next` опубликованный HTML фактически показывает Git hash `62c714a` (ранее мог оставаться старый hash из кэша). Новый Cloudflare version: `a34e2095-1f3a-4a4a-bb70-95d9bd87e7c8`; `/play` и BuildStamp проверены read-only через HTTPS.
- Задачи KONOR теперь отображаются локализованно целиком: украинская версия переводит названия, описание фокуса улицы и подсказки без английских вставок; прогресс остаётся основанным только на сохранённых решениях. Добавлен тест локализации (2/2), TypeScript без ошибок.
- Повторный `npm run build` после этого изменения не завершился за 60 секунд в текущей рабочей среде и был остановлен; непроверенная сборка не публиковалась, предыдущая стабильная Cloudflare-версия сохранена.
- После удаления только временного `.next` с повышенными правами EPERM устранён: чистая `npm run build` завершилась успешно. Полный quality gate: 62 test files / 385 tests, localization audit 117 файлов, preflop pack 10,000 unique strategic spots / invalid 0. Опубликована проверенная сборка коммита `e1c8570` на Cloudflare: version `9c232835-4e5f-433d-98b0-f8c801d2783d`, startup 196 ms, assets 5,220.99 KiB (gzip 1,059.72 KiB). HTTPS `/play` ответил read-only проверкой, старых Netlify-ссылок в HTML нет.
- Исправлен расчёт ежедневных и недельных заданий профиля: прогресс теперь считается по timestamp сохранённых решений (сегодня и текущая UTC-неделя), а не по накопительной статистике за всё время. Добавлены поля `dailyDecisions` и `weeklyCorrectDecisions` и тесты (6/6 targeted, TypeScript без ошибок).
- Исправление опубликовано после успешного OpenNext/Cloudflare build: Worker version `018e4935-eb7a-4574-a134-01e81b1466ce`, startup 139 ms; профиль теперь получает отдельный фактический daily/weekly прогресс.
- Недельные задания получили ключ по дате начала UTC-недели вместо месячного ключа; соседние недели теперь корректно разделены. Targeted tests: 3/3, TypeScript без ошибок.
- Исправление опубликовано на Cloudflare: Worker version `dacb8486-0771-4eb5-b754-a9b183bb12ed`, startup 238 ms; опубликованный код соответствует коммиту `085982c`.
- Синхронизирована граница недели: и ключ задания, и подсчёт weekly quality используют понедельник 00:00 UTC. Добавлен тест воскресенье/понедельник; targeted profile tests: 5/5, TypeScript без ошибок.
- Синхронизирован ключ сохранения тематических событий: чтение и запись прогресса теперь используют ту же Monday-based UTC week, что и профильные задания. Targeted tests: 7/7, TypeScript без ошибок.
- Исправление опубликовано: Cloudflare Worker version `e3e4479d-f5d2-4d8a-bd9b-d0e45c0e3ed0`, startup 106 ms; код соответствует коммиту `2e36c68`.
- Ротация тематических событий также переведена на Monday-based UTC boundary: событие меняется ровно одновременно с ключом прогресса. Targeted tests: 3/3, TypeScript без ошибок.
- Исправление опубликовано: Cloudflare Worker version `344e6b40-8fcf-4ffc-84d8-6e81857f022a`, startup 261 ms; код соответствует коммиту `a5d58bf`.
- Добавлена безопасная миграция legacy epoch-week ключей событий в Monday-based формат: существующий прогресс не сбрасывается после обновления. Targeted event tests: 4/4, TypeScript без ошибок.
- Миграция legacy-прогресса опубликована: Worker version `38cce69c-839f-4c5d-b8f6-18df0a56491c`, startup 105 ms; код соответствует коммиту `855d9e0`.
- Полный quality gate после миграции: 62 test files / 391 tests passed, localization audit 117 файлов, preflop pack 10,000 unique strategic spots / invalid 0; MTT simulation включает 10,000 полных и 1,000 multiway-траекторий.
- В профиле добавлены локализованные описания целей ежедневных и недельных заданий KONOR; пользователь теперь видит не только счётчик, но и конкретное условие выполнения. Targeted tests: 4/4, TypeScript без ошибок.
- Изменение опубликовано: Cloudflare Worker version `1e404896-8844-4134-9aca-aa5090c92771`, startup 128 ms; код соответствует коммиту `44666e5`.
- В профиле нового пользователя теперь видны задания KONOR с нулевым фактическим прогрессом и локализованными целями; статистика не выдумывается. Targeted challenge tests: 4/4, TypeScript без ошибок.
- Изменение опубликовано: Cloudflare Worker version `5f1b4387-733b-470c-aff2-6319396404a9`, startup 278 ms; код соответствует коммиту `20dcf7c`.
- Полный quality gate после блока нового пользователя: 62 test files / 392 tests passed, localization audit 117 файлов, preflop pack 10,000 unique strategic spots / invalid 0; 10,000 полных и 1,000 multiway-траекторий.
- Исправление опубликовано на Cloudflare: Worker version `5c227cc9-5625-4cb4-ab28-966975fae994`, startup 194 ms; код соответствует коммиту `007f197`.

## 2026-12-08 — localized achievement copy

- `careerAchievements` now accepts `ua`/`en` and localizes titles plus descriptions, including street-specific wording.
- `ProfilePage` passes the selected language and no longer maintains a brittle title translation map.
- Regression evidence: `src/lib/careerAchievements.test.ts` 2/2; `npx tsc --noEmit` passed.
- Git commit: `fac83d0`. Cloudflare deployment is intentionally pending the next consolidated quality gate.

## 2026-12-08 — Cloudflare publication

- `npm run check`: 62 test files / 393 tests; localization audit 117 files; preflop pack 10,000 unique strategic spots, invalid 0.
- `npm run cf:deploy`: successful production preview on `https://sharky-mini-app.bondarchukandrey27.workers.dev`.
- Cloudflare version: `d7e04a27-9c3e-47b9-9700-a7fcafcc64bc`; `/play` and `/profile` returned HTTP 200; `/play` contained no Netlify marker.
- Published static asset upload: 3 changed assets, total 5223.59 KiB / gzip 1060.35 KiB; Worker startup 118 ms.

## 2026-12-08 — postflop fallback localization

- Unsupported and experimental fallback status messages now go through the central translator; Ukrainian users no longer see the previous English strings.
- Regression evidence: `i18n.test.ts` 4/4 and TypeScript check passed.
- Published Cloudflare version: `469f56ea-9708-410d-a907-51d08639dc7a`; assets 5224.45 KiB / gzip 1060.49 KiB; Worker startup 107 ms.

## 2026-12-08 — solver status localization

- Localized `Precomputed MTT solver strategy` for Ukrainian users and routed the status through `t(...)`.
- Regression evidence: `i18n.test.ts` 4/4 and TypeScript check passed.
- Published Cloudflare version: `cb995bce-5494-40dd-a1cb-b219a72a3dff`; assets 5224.69 KiB / gzip 1060.53 KiB; Worker startup 119 ms.

## 2026-12-08 — final postflop status copy cleanup

- Localized unsupported solver, preflop all-in, and multiway fallback status text; server exception details are no longer exposed in the user-facing status.
- Regression evidence: `i18n.test.ts` 4/4 and TypeScript check passed.
- Published Cloudflare version: `645aa901-11a6-4011-8383-0b6bb3e4ea30`; assets 5225.66 KiB / gzip 1065.27 KiB; Worker startup 94 ms.

## 2026-12-08 — consolidated regression gate

- Full `npm run check` passed: 62 test files / 394 tests.
- Localization audit: 117 user-facing source files; preflop audit: 10,000 unique IDs and strategic spots, invalid 0.
- Full simulation coverage remained green: 10,000 deterministic trajectories and 1,000 interactive multiway trajectories.

## 2026-12-08 — fallback board safety

- `completeFallbackBoard` now canonicalizes only real deck cards, drops invalid inputs, and removes collisions with private cards before filling the runout.
- Regression evidence: `mttPostflopFallback.test.ts` 19/19; full gate 62 files / 395 tests.
- Published Cloudflare version: `2587e2b9-75d7-4909-8db7-e72c0e0b9b2c`; assets 5225.85 KiB / gzip 1060.76 KiB; Worker startup 140 ms.

## 2026-12-08 — collection localization

- Collection titles and locked milestone descriptions are now generated by `collectionsFor(language)`, removing UI-side string replacements.
- Regression evidence: collection/career tests 5/5 and TypeScript check passed.
- Published Cloudflare version: `91da774a-532f-4c54-add0-b21dc4aff883`; assets 5225.86 KiB / gzip 1060.73 KiB; Worker startup 86 ms.

## 2026-12-08 — one-time career achievement rewards

- Completed tournaments now calculate newly earned career achievements from recorded decisions and grant each reward XP once.
- Earned achievement IDs persist in `sharky-career-achievements-v1`; repeated tournament completion cannot duplicate rewards.
- Regression evidence: full gate 62 files / 397 tests; career reward test covers first award and replay suppression.
- First deploy attempt timed out at the Cloudflare API; retry succeeded.
- Published Cloudflare version: `28817ebd-93f2-447a-b8dc-68e7c1a47ebf`; assets 5229.61 KiB / gzip 1061.17 KiB; Worker startup 132 ms.

## 2026-12-08 — cumulative career milestones

- Career achievement facts now accumulate across completed tournaments (`sharky-career-achievement-stats-v1`), so milestones such as 50 hands are not limited to one tournament deck.
- Regression evidence: full gate 62 files / 398 tests; cross-tournament merge test passed.
- Published Cloudflare version: `ab8f7c68-ebd8-40dd-8a2f-1a3777e13a16`; assets 5230.98 KiB / gzip 1061.44 KiB; Worker startup 108 ms.

## 2026-12-08 — challenge rewards

- Daily decisions, weekly quality, and daily focus challenges now persist progress with UTC day/week boundaries and award XP once per challenge ID.
- Challenge state is stored under `sharky-training-challenges-v1`; normal hand completion invokes the reward ledger without blocking play.
- Regression evidence: full gate 62 files / 399 tests; challenge reward/reset test passed.
- Published Cloudflare version: `eb486892-3722-4a18-a7df-983590bbee26`; assets 5233.21 KiB / gzip 1066.84 KiB; Worker startup 117 ms.

## 2026-12-08 — challenge focus reward safety

- Removed automatic focus XP from generic hand decisions. Focus rewards are now reserved for a verified weakest-street profile, preventing unsupported rewards from being shown when the profile has insufficient evidence.
- Daily decision and weekly quality rewards remain persisted and one-time; challenge progress still survives reloads and UTC period changes.
- Regression evidence: `trainingChallenges.test.ts` 5/5; TypeScript check passed.
- Published Cloudflare version: `df9c826e-0bb7-48c8-88af-69b3005358c0`; assets 5233.07 KiB / gzip 1066.79 KiB.

## 2026-12-08 — challenge catalog reward honesty

- The profile no longer displays a focus XP reward while the focus ledger is intentionally gated on a verified weakness profile.
- The focus challenge remains visible as a learning objective, with localized copy explaining why its reward is not yet available; daily and weekly XP rewards are unchanged.
- Regression evidence: `trainingChallenges.test.ts` 5/5; `npx tsc --noEmit` passed; production OpenNext build passed.
- Published Cloudflare version: `1b75bbb4-083f-40c6-bf29-0ba0ae765f31`; assets 5233.33 KiB / gzip 1066.89 KiB; Worker startup 112 ms.

## 2026-12-08 — mobile smoke and full regression gate

- Local mobile WebView smoke reached the real MTT table, completed a fold, showed the next-hand control, and dealt a different hand (`A♥ A♠` → `Q♦ 7♦`) on the next hand. This confirms the completed-hand transition is not fixed to one scenario.
- The longer automated WebView loop hit the browser harness timeout before a 20-hand sample could be completed; it is intentionally not counted as full E2E coverage.
- Full quality gate passed: 62 test files / 399 tests; localization audit scanned 117 user-facing files; preflop audit reported 10,000 unique IDs and strategic spots with 0 invalid entries.

## 2026-12-08 — Windows build cleanup resilience

- `scripts/clean-build.mjs` now retries deletion of generated `.next`/`.open-next` trees and reports a scoped EPERM diagnostic instead of failing silently.
- A stale generated tree was removed with elevated local rights only; no source, user data, or ignored training packs were touched.
- Production build succeeded; `verify:next-build` confirmed build ID `cqbEuQ5SDOAnw4zKhvMm1` and all four required server artifacts (188,295 bytes).

## 2026-12-08 — preflop pack traversal proof

- Added a regression proving the ordinary coprime-stride traversal visits all 10,000 active training entries exactly once before wrapping to the first index.
- Targeted evidence: `preflopTrainingDeal.test.ts` 5/5; TypeScript check passed.

## 2026-12-08 — terminal all-in board consistency

- Terminal preflop all-ins now expose the complete five-card runout with `currentStreet: river`; the UI can no longer label a river while slicing the board to three cards.
- Regression evidence: TypeScript passed; MTT simulation and postflop fallback suites passed (78 tests).
- Published Cloudflare version: `743260dd-5d88-43f3-b8ea-2ce4be7cd6a3`; assets 5233.37 KiB / gzip 1066.89 KiB; Worker startup 105 ms.

## 2026-12-08 — post-deploy regression gate

- Cloudflare artifact verification passed: worker 2,216 bytes, 3,905 asset files.
- Full `npm run check` passed: 62 test files / 400 tests; localization audit 117 files; preflop pack 10,000 unique IDs and strategic spots, invalid 0.

## 2026-12-08 — compact KONOR question surface

- The optional `KonorAIAsk` surface no longer renders three persistent question buttons; it uses one compact localized disclosure and reveals the question choices only on demand.
- This preserves manual questions without competing with initiative coach messages or the poker table.
- Regression evidence: TypeScript passed; KONOR route and localization tests passed (7 tests).
- Published Cloudflare version: `d9a9407f-a117-4cf6-a78e-cf3b212d8569`; assets 5235.56 KiB / gzip 1066.80 KiB; Worker startup 99 ms.
- Published Cloudflare version: `7d8467ef-b4bc-4288-89ed-8847eee10fab`; assets 5233.37 KiB / gzip 1066.88 KiB; Worker startup 131 ms.

## 2026-12-08 — evidence-based coach tone

- Replaced generic praise such as “Perfect choice” and “Brilliantly played” with factual statements about the supplied chart support and frequency.
- This keeps mixed-strategy feedback educational and avoids treating frequency alone as proof of an ideal decision.
- Regression evidence: coach feedback, strategy assessment, localization, and TypeScript checks passed (21 tests).
- Published Cloudflare version: `3ac0e0a3-fd00-48ba-8372-fce1446f5b93`; assets 5233.04 KiB / gzip 1066.81 KiB; Worker startup 100 ms.

## 2026-12-08 — contextual KONOR questions

- Integrated the compact `Ask KONOR` disclosure into solver verdicts. It receives only the visible street, hero action/position, board, and pot context; no hidden opponent cards or internal bot parameters are sent.
- Manual questions remain optional and appear next to a concrete explanation, rather than as persistent global controls.
- Regression evidence: TypeScript passed; KONOR route and coach tests passed (4 tests).
- Published Cloudflare version: `58ff40b2-1201-48f4-928d-a27de05b2db2`; assets 5235.54 KiB / gzip 1066.79 KiB; Worker startup 108 ms.

## 2026-12-08 — localized KONOR transport errors

- The contextual question surface now ignores raw API error strings and shows a localized, non-technical message while preserving algorithmic gameplay fallback.
- Regression evidence: TypeScript passed; KONOR route and localization tests passed (7 tests).

## 2026-12-08 — paused after multiway payout handoff

- Fixed a user-facing dead end after a terminal multiway postflop payout: the payout panel now includes an explicit localized `Next hand` action wired to the existing hand finalization path.
- No payout math, player data, Supabase state, or production configuration was changed.
- Regression evidence: TypeScript passed; `multiwayPostflopFallback.test.ts` and `postflopBetting.test.ts` passed (24 tests).
- Commit: `1a63642 fix(multiway): expose next hand after payouts`.
- The subsequent production build stalled during `next build` and was stopped safely; no incomplete Cloudflare deployment was published.

## 2026-12-08 — работа приостановлена по запросу владельца

- За последний рабочий цикл завершены локализация `VerdictView` и блокировка непроверенных postflop fallback-действий: кнопки доступны только при наличии индексированного EV, иначе показывается безопасный пропуск без остановки игры.
- Проверки: полный `npm run check` — 62 test files / 400 tests; TypeScript — успешно; пакет префлопа — 10 000 уникальных стратегических ситуаций, invalid 0; отдельные multiway/postflop regression suites — успешно.
- Последний опубликованный стабильный Worker: Cloudflare Version ID `f581ef47-f0b4-4b50-84ed-a56d9364bd9c`, кодовый коммит `04dcded`, URL: https://sharky-mini-app.bondarchukandrey27.workers.dev/play.
- Документационный коммит после публикации: `079804f`.
- Текущие ограничения: production `next build` в последнем цикле зависал и был остановлен безопасно; полноценный Telegram WebView E2E и художественная проверка 30 портретов остаются неполными; Groq/Supabase не перепроверялись в этом остановленном цикле.
- Новые игровые функции и новые публикации после этой записи не выполнялись. Глобальная цель SHARKY V3 остаётся открытой для последующего продолжения.

## 2026-12-08 — postflop EV-gating robustness

- Усилена защита postflop UI: безопасный пропуск показывается, если ни одна из трёх первичных кнопок не разрешается в индексированное EV-действие, даже когда в массиве узла присутствуют отдельные конечные числовые значения.
- Проверки: полный `npm run check` — 62 test files / 400 tests; отдельные postflop/solver suites — 24 tests; OpenNext production build завершён успешно.
- Кодовый коммит: `36d9f4e`.
- Опубликованный Cloudflare Version ID: `a7f544c7-e6f6-498d-9c30-84ed0b50bc57`; upload 5225.12 KiB / gzip 1064.30 KiB; Worker startup 205 ms.

## 2026-12-09 — компактная основная навигация

- Основная верхняя навигация теперь содержит только два игровых входа: `Гра` и `Префлоп`. Профиль и история доступны через компактное меню `Ще`, сохраняя существующие маршруты.
- Проверки: TypeScript, i18n-тесты и полный quality gate — 62 test files / 400 tests; localization audit 117 файлов; пакет 10 000 ситуаций, invalid 0.
- Опубликованный Cloudflare Version ID: `610f6483-ddcf-467a-8426-85136c34b0ee`; upload 5226.66 KiB / gzip 1064.56 KiB; Worker startup 140 ms.
- Кодовый коммит: `d8791d0`.

## 2026-12-09 — опубликованная browser smoke-проверка навигации

- Через свежий Cloudflare URL с cache-busting query проверен фактический интерфейс: отображаются только ссылки `Грати` и `Префлоп`; раскрытие `Ще` показывает `Профіль` и `Історія`.
- Build stamp на странице: `d8791d0`; украинская локализация и event/progress UI отображаются без Netlify-маркера.
- Это smoke-проверка опубликованного браузерного интерфейса, не замена полноценному Telegram WebView E2E на четырёх мобильных разрешениях.

## 2026-12-09 — воспроизводимость production-артефакта

- `npm run verify:next-build` завершён успешно: `ok=true`, buildId `mpk89VNb6nWyJyle8gvVk`, проверено 4 артефакта, server bundle 182636 bytes.
- Проверка подтверждает, что production-артефакты текущего рабочего дерева собираются и читаются без зависания; это не заменяет мобильный Telegram E2E.

## 2026-12-09 — компактный KONOR на мобильных экранах

- В media-query до 560 px портрет KONOR уменьшен до 68×76 px, а на экранах до 370 px — до 64×72 px; текст комментария получает больше пространства без изменения игровой логики.
- TypeScript и профильные coach/i18n-тесты: 5/5; OpenNext production build завершён успешно.
- Cloudflare Version ID: `9181e7af-cb47-424f-906d-bd0fcc6ba8c5`; upload 5226.66 KiB / gzip 1069.36 KiB; Worker startup 119 ms.
- Кодовый коммит: `361e524`.

## 2026-12-09 — доступность вторичного меню

- Пункты `Профіль` и `Історія` получили локализованные `aria-label`, а меню `Ще` — явный `focus-visible` контур для клавиатурной и assistive-навигации.
- TypeScript и i18n-тесты: 5/5; OpenNext production build завершён успешно.
- Cloudflare Version ID: `9ca2c005-8cca-475a-99bc-b5cdabed87d7`; upload 5226.83 KiB / gzip 1064.60 KiB; Worker startup 309 ms.
- Кодовый коммит: `d2cb67c`.

## 2026-12-09 — доступность проверена после публикации

- Постоянный URL с build stamp `d2cb67c` отвечает `HTTP 200`; новая сборка содержит accessibility-метки вторичного меню.
- OpenNext deploy: Cloudflare Version ID `9ca2c005-8cca-475a-99bc-b5cdabed87d7`.
- Принудительный viewport API в текущем CUA-сеансе недоступен, поэтому полноценные размеры 375/390/393/430 px остаются отдельным незавершённым E2E-блоком; это не объявляется выполненным по одному smoke-тесту.

## 2026-12-09 — визуальный smoke опубликованного стола

- На свежем Cloudflare URL визуально подтверждены покерный стол, центрированный банк, event-прогресс, нижняя зона героя и рисованные портреты соперников.
- Изображение осмотрено в браузере, но не сохранено как репозиторный артефакт; полноценная проверка на фиксированных мобильных viewport всё ещё требует отдельного браузерного runner.

## 2026-12-09 — симуляция 100 000 решений соперников

- `npm run simulate:opponents` завершён успешно: 100 020 воспроизводимых префлоп-решений (3 334 на каждого из 30 профилей).
- Фактические показатели по архетипам: TAG VPIP 34.5% / PFR 27.5% / RFI 30.6% / 3-Bet 18.3%; LAG 49.3% / 38.2% / 41.8% / 27.3%; Nit 13.4% / 7.4% / 9.1% / 2.3%; Maniac 60.3% / 54.7% / 55.9% / 51.0%; Calling Station 44.7% / 12.8% / 16.6% / 1.7%; Loose Passive 40.0% / 15.7% / 20.4% / 1.8%.
- Fold to 3-Bet также рассчитан относительно возможностей: TAG 57.1%, LAG 40.9%, Nit 73.6%, Maniac 26.6%, Calling Station 44.6%, Loose Passive 54.6%.

## 2026-12-09 — уникальность портретов усилена

- Проверка обнаружила две коллизии в полном наборе признаков 30 соперников. Детерминированный расчёт цвета одежды дополнен вторым сигналом имени; теперь все 30 JSON-наборов признаков уникальны.
- Регрессия `avatarTraits.test.ts` ужесточена до ровно 30 уникальных наборов; полный gate: 62 test files / 400 tests, localization 117 файлов, preflop invalid 0.
- Кодовый коммит: `9ad5f9b`.
- Cloudflare Version ID: `5df565c0-3181-421e-bf80-16659f295064`; upload 5226.86 KiB / gzip 1064.61 KiB; Worker startup 106 ms.

## 2026-12-09 — короткие мобильные viewport

- Добавлен media-query для ширины до 430 px и высоты до 760 px: уменьшены только служебные вертикальные отступы верхней навигации, карточек и event-strip; область стола, карт и кнопок действий не сжимается.
- Полный gate: 62 test files / 400 tests; localization audit 117 файлов; preflop invalid 0; OpenNext build успешен.
- Кодовый коммит: `b91fb9c`.
- Cloudflare Version ID: `8bc8ff85-1076-45f5-8eb1-883425a906a2`; upload 5226.86 KiB / gzip 1064.60 KiB; Worker startup 94 ms.

## 2026-12-09 — опубликованный E2E smoke: English и Preflop

- На Cloudflare URL с build stamp `361e524` переключение на English изменило навигацию, игровой контекст и event-текст на английский.
- Кнопка `Preflop` открыла отдельное приветствие и запустила реальную префлоп-раздачу; фактические карты в сессии были `A♠ 4♠`, отличаясь от предыдущей `K♦ T♠`.
- Проверено через accessibility tree опубликованного браузерного интерфейса. Это smoke-проверка, не полный Telegram WebView E2E по всем мобильным размерам.

## 2026-12-09 — safe-area для Telegram WebView

- В viewport-конфигурацию добавлен `viewportFit: cover`, чтобы CSS safe-area корректно учитывал нижнюю область iPhone и Telegram WebView.
- Проверки после изменения: TypeScript успешен; Next/OpenNext verification успешен (`buildId: CqN2FEpS9z2l0PQvzxv3v`); полный gate — 62 test files / 400 tests, localization audit 117 файлов, preflop 10 000 уникальных ID и strategic spots, invalid 0, multiway 1000, deterministic trajectories 10 000.
- Кодовый коммит: `8910c44`.
- Cloudflare Version ID: `29f502fb-e6a5-4cf2-8f5f-1e41e6b59e77`; URL: https://sharky-mini-app.bondarchukandrey27.workers.dev/play; upload 5226.92 KiB / gzip 1064.60 KiB; Worker startup 167 ms.

## 2026-12-09 — фактический борд в solver-контексте

- Убран фиксированный текст `Q♠ J♥ 2♥` из описания поддерживаемой solver-ветки. Контекст теперь показывает фактические карты борда текущей раздачи; добавлена отдельная украинская строка локализации с параметром `{{board}}`.
- Полный gate после изменения: 62 test files / 400 tests; localization audit 117 файлов; preflop invalid 0.
- Кодовый коммит: `c3a1ae3`.
- Cloudflare Version ID: `3be1f424-7a3d-433b-a2f8-8491595b0e8b`; URL: https://sharky-mini-app.bondarchukandrey27.workers.dev/play; upload 5227.21 KiB / gzip 1064.63 KiB; Worker startup 113 ms.
- Локальная проверка DNS из текущего окружения не удалась (`Этот хост неизвестен`); это ограничение сети среды, а не результат деплоя. Wrangler подтвердил успешную загрузку и публикацию Worker.

## Контроль P0 EV (актуальный аудит)

- Аудит `public/mtt-preflop-v1/index.json` показывает: 10 000 из 10 000 исходных префлоп-ситуаций имеют `ev.status = unavailable`. Поэтому они не могут честно считаться доступными EV-узлами; приложение не должно выдавать их как оценимые решения.
- Терминальный модуль `terminalMttPreflopEv` покрывает только heads-up all-in call/fold узлы с валидной equity-матрицей. Расширение покрытия до обычных open/3-bet ветвей требует отдельной проверенной модели продолжения и не было подменено частотами чарта.

## 2026-12-09 — P0-защита EV выдачи

- Добавлена `evReadyPreflopSituations`: строки с `ev.status = unavailable` не привязываются к live-раздаче как численно оценённые ситуации.
- При отсутствии хотя бы одного exact/approximate EV-узла pack не создаёт ложный chart-linked verdict; пользователь получает безопасный пропуск вместо непроверенного решения.
- Добавлен регрессионный тест для разделения chart-only и EV-ready строк.
- Gate: 62 test files / 401 tests; localization 117 файлов; preflop invalid 0.
- Кодовый коммит: `25b34f5`.
- Cloudflare Version ID: `cc1fb865-408c-4e4c-9839-ade5d1ec259a`; URL: https://sharky-mini-app.bondarchukandrey27.workers.dev/play; upload 5227.21 KiB / gzip 1064.64 KiB; Worker startup 144 ms.

- Аудитор `scripts/audit-preflop-pack.mjs` расширен выводом `evStatus`; текущий фактический результат: `{ unavailable: 10000 }`. Это делает отсутствие EV видимым в автоматическом gate, а не только в ручном анализе.

## 2026-12-09 — устойчивость к неполному EV metadata

- `evReadyPreflopSituations` теперь безопасно обрабатывает отсутствующее поле `ev` в старых/повреждённых строках и исключает его без падения загрузчика.
- Регрессионный тест покрывает `unavailable`, `exact`, `approximate` и полностью отсутствующую metadata.
- Targeted tests и TypeScript прошли; Cloudflare Version ID: `33826af6-cebb-4d65-90fc-c0396dfd2167`.
- Кодовый коммит: `6c7c979`.

## 2026-12-09 — видимый статус очереди EV

- В режиме «Префлоп» добавлено явное локализованное состояние, если в пакете нет ни одного exact/approximate EV-узла: chart-only решения не выдаются, а пользователю объясняется причина ожидания расчётов.
- Проверка: TypeScript и targeted preflop tests прошли.
- Кодовый коммит: `48ab3bb`.
- Cloudflare Version ID: `d81c5c9d-ffe4-459e-813a-a260113873ac`; upload 5228.74 KiB / gzip 1064.97 KiB; Worker startup 195 ms.

- Повторный полный gate после UI-изменения: 62 test files / 401 tests; localization audit 117 файлов; preflop `evStatus: { unavailable: 10000 }`, invalid 0; 1000 multiway и 10 000 deterministic trajectories.

- Полный gate повторён после публикации статуса очереди EV: 62 test files / 401 tests, TypeScript, localization 117 файлов и audit preflop 10 000/10 000 unique без invalid. Это подтверждает соответствие опубликованной версии `d81c5c9d-ffe4-459e-813a-a260113873ac` проверенному исходному состоянию.

## 2026-12-09 — provenance приближённой EV-модели

- `approximatePreflopEv` теперь возвращает обязательные поля `model: single-node-chip-ev`, `simulationCount: 0` и `errorBoundBb: null`.
- Это явно отделяет закрытую модельную оценку от Monte Carlo, rollout и solver EV; числовой результат нельзя представить как GTO или статистическую симуляцию.
- Targeted tests и TypeScript прошли.
- Кодовый коммит: `ba69d9e`.
- Cloudflare Version ID: `5f999599-7ce0-40da-b25c-6ef5e2d160a6`; upload 5228.74 KiB / gzip 1064.97 KiB; Worker startup 107 ms.

## 2026-12-09 — явные допущения approximate EV

- В результат approximate EV добавлен `assumptionNotes`: fold имеет нулевой incremental EV, call использует только переданные equity/realization, raise не моделирует последующие улицы и ICM.
- Это делает образовательную модель самодокументируемой и запрещает трактовать её как solver/GTO.
- Targeted EV tests и TypeScript прошли.
- Кодовый коммит: `1382723`.
- Cloudflare Version ID: `4612c407-d877-403b-9841-4b918db7b805`; upload 5228.74 KiB / gzip 1069.77 KiB; Worker startup 139 ms.

## 2026-12-09 — остановка непроверенного префлоп-цикла

- Если режим «Префлоп» загружает pack без exact/approximate строк, MTT Trainer больше не запускает автоматический цикл пропусков и не показывает пустые решения. Вместо этого отображается локализованное состояние очереди EV с объяснением причины.
- Проверено: targeted preflop/i18n tests (8 tests) и TypeScript прошли.
- Кодовый коммит: `1d3948d`.
- Cloudflare Version ID: `e7c505b1-5a68-45bb-8246-b82307deafc9`; upload 5230.97 KiB / gzip 1065.30 KiB; Worker startup 126 ms.

## 2026-12-09 — браузерная проверка fallback-блока

- До исправления опубликованный режим «Префлоп» при ошибке загрузки pack оставлял `preflopPack=null` и откатывался к обычной MTT-раздаче (в браузере наблюдалась рука J♠ 3♠).
- В `715b398` добавлено явное состояние загрузки/недоступности EV-пака. При выборе «Префлоп» опубликованная сборка теперь показывает «Preflop calculations queued» и не выдаёт непроверенные руки.
- Проверено в мобильном браузере по адресу `https://sharky-mini-app.bondarchukandrey27.workers.dev/play?build=80f1caa5`: отображаются очередь расчётов, причина отсутствия verified EV и доступность обычной игры; fallback к MTT не происходит.
- Cloudflare Version ID: `80f1caa5-929c-479b-9a82-6710b4b95d25`.

## 2026-12-09 — конкретизация карт в KONOR

- Исправлена передача контекста в `/api/konor/coach`: вместо объектов `Card` теперь отправляются сериализованные обозначения фактических карт героя (`Ah`, `Jh` и т. п.).
- Алгоритмический fallback выводит эти карты в реплике и больше не может показать `[object Object]`.
- Регрессионный тест маршрута KONOR: 4/4; TypeScript без ошибок.
- Исправление опубликовано на Cloudflare Worker `dcdd361e-713e-4a4f-9e81-e91703040baa`.
- Полный quality gate после изменения: 62 test files / 402 tests; localization audit 117 файлов; префлоп-пак 10 000 уникальных strategic spots, invalid 0. EV-покрытие пакета остаётся `unavailable: 10000` и поэтому корректно не выдаётся пользователю.

## 2026-12-09 — устранён фиксированный текст постфлоп-борда

- Статическая postflop-подсказка больше не называет демонстрационный борд `Q♠ J♥ 2♥`; она строится из фактического текущего борда и сообщает, что включены только узлы с подтверждённым EV.
- TypeScript и профильные тесты постфлоп/таблицы: 11/11.
- Исправление опубликовано на Cloudflare Worker `bff1fe42-e35b-44d4-861f-5da8763e7365`.

## 2026-12-09 — использование подтверждённых Full Hand preflop EV

- В интерфейс подключены terminal preflop EV-записи, уже сохранённые в Full Hands. Совпадение принимается только при одинаковых картах героя, позиции, `toAct` и длине истории действий.
- EV не переносится на похожие chart-only строки и не создаётся эвристически; остальные узлы по-прежнему безопасно пропускаются.
- Профильные тесты Full Hands/terminal EV: 19/19; TypeScript без ошибок.
- Изменение опубликовано на Cloudflare Worker `5f37f032-2f58-480e-aeee-7a588531eb6c`.
- Проверка точного сопоставления вынесена в `exactMttFullHandPreflopEv`; регрессионное покрытие Full Hands: 5/5.
- Финальная публикация этого этапа: Cloudflare Version ID `c6ac8c1e-7170-42c5-aff8-23b8cd089860`.
- Full Hands regression теперь явно проверяет наличие всех 50 exact terminal preflop EV-записей; это не смешивается с 10 000 chart-only строками.

## 2026-12-09 — отображение рассчитанного aggressive sizing

- Префлоп-кнопка агрессивного действия теперь показывает единственный рассчитанный и ограниченный стеком target (`Raise N.N BB`), полученный из того же sizing-правила, которое применяет игровой движок.
- Свободный slider и произвольный пользовательский sizing не возвращены.
- TypeScript и MTT-тесты: 64/64.
- Опубликовано на Cloudflare Worker `9ba82e38-f19e-4d01-92b0-9c37456e1ef5`.

## 2026-12-09 — отдельный индекс exact preflop EV

- Создан воспроизводимый `scripts/build-mtt-preflop-ev-index.mjs` и статический `public/mtt-full-hands/preflop-ev-index.json`.
- Индекс содержит ровно 50 узлов с provenance `terminal-all-in-equity` и политикой `exact-terminal-only`; 10 000 chart-only ситуаций в него не попадают.
- Добавлен типизированный загрузчик и регрессионная проверка индекса: 8/8 профильных тестов.
- Индекс опубликован на Cloudflare Worker `946fdaf6-dc66-46c9-aad4-0bd41ffd62d5`.

## 2026-12-09 — выдача exact Full Hand EV в префлоп-тренажёре

- Префлоп-режим теперь использует 50 узлов из `preflop-ev-index.json`, когда основной пакет 10 000 ситуаций содержит только chart-only строки без EV.
- Узел загружается по фактическому `handId` и `decisionIndex`; пользователю показывается сохранённое состояние с реальными картами, позицией и историей действий Full Hand.
- Для каждого пользователя ведётся отдельный localStorage-набор выданных узлов (`sharky-full-hand-ev-dealt-v1:*`), поэтому завершённые exact-ситуации не повторяются после перезапуска. При исчерпании архива выводится понятное сообщение, а chart-only spot не подменяет EV.
- Проверки: TypeScript без ошибок; MTT Full Hands/библиотека/движок — 67/67 тестов. Архив остаётся ограниченным 50 exact terminal nodes; покрытие 10 000 исходных строк не заявляется.
- Сборка OpenNext/Cloudflare выполнена; опубликован Worker `sharky-mini-app`, Version ID `5f536bb7-78c6-4dd9-b00e-dd03fd30c87f`. Локальная DNS-проверка в текущей среде не разрешила hostname, поэтому HTTP smoke-test оставлен для ручной проверки владельцем.
- Резервный exact-EV путь также опубликован после проверки: Cloudflare Version ID `3c940d2f-aecf-4b18-a9dc-d9ace9e71886`.
- Полный quality gate после последнего изменения: 62 test files / 404 tests; localization audit — 117 файлов; preflop audit — 10 000 уникальных strategic spots, invalid 0, chart-only EV status `unavailable: 10000`. Математический архив exact terminal EV остаётся отдельным источником на 50 узлов.
- Выбор exact-узлов вынесен в тестируемую политику `pickUnseenMttFullHandPreflopEvNode`; добавлен тест повторов/исчерпания архива. Профильные тесты Full Hands: 6/6. Опубликован Cloudflare Version ID `1d7ecdef-ed57-4238-b9af-e84c3b54b698`.
- Статус префлоп-пака локализован и теперь явно сообщает о наличии 50 проверенных exact terminal-вузлов вместо вводящего в заблуждение «расчёты в очереди». Опубликован Cloudflare Version ID `a5524917-cba9-4333-baaf-7b4fc09db85a`.
- Мобильный браузерный E2E после загрузки production: префлоп выдал exact-ситуацию `44` на BB против рейза HJ; доступны только Fold/Call с рассчитанным EV, после выбора показаны EV loss `1.72 BB`, лучшая альтернатива и полный чарт. Исправлена гонка, которая ранее оставляла chart-only Full Hand без EV. Исправление опубликовано с Version ID `282e2295-8dc5-4c55-9f53-49e682adfdf9`.

## 2026-12-09 — пауза SHARKY V3

Работа приостановлена по распоряжению владельца из-за ограничения кредитов. Новые расчёты, тесты и сборки после этого решения не выполнялись.

Последний завершённый цикл реализовал: exact terminal-EV архив Full Hands; персональную выдачу unseen-узлов; фильтрацию exact-ситуаций по размеру стола и позиции; устранение гонки загрузки EV-индекса; локализованный статус источника EV; мобильную проверку exact-раздачи и EV-разбора.

Текущее покрытие: 50 ситуаций/узлов с `terminal-all-in-equity` и полными EV альтернативами. Исходный пакет содержит 10 000 chart-only ситуаций (`evStatus: unavailable`), они не выдаются как рассчитанный EV. Поэтому не все игровые действия во всём приложении имеют EV: exact-префлоп архив — да; chart-only и fallback-ветви — нет, они блокируются или пропускаются без оценки.

Последний опубликованный runtime: Cloudflare Version ID `282e2295-8dc5-4c55-9f53-49e682adfdf9`, URL `https://sharky-mini-app.bondarchukandrey27.workers.dev/play`, Git-основа `e0cd957`. Последний локальный коммит `d50a36d` фильтрует архив по текущему столу/позиции, но его публикация была остановлена во время сборки и в Cloudflare не попала. Последний коммит документации перед паузой — `bd5e6aa`.

Визуально уже опубликованы компактная двухрежимная навигация Play/Preflop, улучшенный мобильный стол, портрет KONOR, индивидуальные портреты соперников, компактные XP-индикаторы, события и адаптивные панели. Сохраняются ограничения: полноценный глобальный редизайн и все 30 художественных портретов не доведены до подтверждённого production-качества; Groq/Supabase в этом цикле не менялись.

Следующий этап через два дня: сначала опубликовать и проверить `d50a36d` (фильтрация exact-узлов), затем расширять EV-покрытие только документированными расчётами и отдельно вести очередь оставшихся 10 000 chart-only ситуаций. Не начинать с повторного аудита.

## 2026-12-12 — оценка передачи SHARKY V3

По запросу владельца масштабная разработка не возобновлялась: оставшийся объём существенно превышает четыре часа. Создана отдельная ветка `codex/sharky-v3-handoff-20261212` и коммит `2961985` только с документацией для следующего AI-разработчика: `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/CODE_MAP.md`, `docs/MATH_ENGINE.md`, `docs/DESIGN_SYSTEM.md`, `docs/KNOWN_ISSUES.md`, `docs/ROADMAP.md`, `docs/AI_HANDOFF.md`; `docs/DEPLOYMENT.md` дополнен правилами безопасной публикации.

Актуальный доказанный статус: 43 задачи Completed, 56 Partial, 1 Not started (подробно в `docs/SHARKY_V3_TASK_AUDIT.md`). Exact EV покрывает 50 terminal Full Hand узлов из 10,000 исходных префлоп-строк; остальные chart-only строки не выдаются как numeric EV. Последний подтверждённый опубликованный runtime: Cloudflare Version ID `282e2295-8dc5-4c55-9f53-49e682adfdf9`, URL `https://sharky-mini-app.bondarchukandrey27.workers.dev/play`, Git-основа `e0cd957`. Push в GitHub и production deploy в этом цикле не выполнялись.

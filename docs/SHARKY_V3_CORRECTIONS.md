# SHARKY V3 — корректировки владельца

Дата фиксации: 2026-12-08

## Абсолютный приоритет P0

- Пользователь видит только легальные действия, для которых заранее рассчитан EV.
- Свободные размеры ставок и рейзов удаляются из игрового интерфейса.
- Базовая панель содержит не более трёх смысловых действий: Fold, Check/Call и Bet/Raise/All-in.
- Агрессивный размер определяется математической моделью и должен быть легальным.
- До показа узла рассчитываются EV всех доступных альтернатив из одной точки отсчёта; вложенные фишки считаются невозвратными.
- Различаются точный, solver и приближённый модельный EV с числом симуляций, погрешностью и допущениями.
- Узлы без надёжной оценки остаются в исходной базе и очереди расчёта, но не выдаются игроку.
- Все достижимые продолжения должны быть рассчитаны до показа следующего действия; сбой не должен зависать или несправедливо оценивать решение.
- Сохраняются корректные multiway, side pots, payouts и all-in переходы.

## Приоритет интерфейса

- В верхней навигации остаются только «Гра / Play» и «Префлоп / Preflop».
- Академия и карьера доступны внутри игры и профиля; Poker Rush, Exam и старый Duel не показываются в навигации.
- Вторичные панели (профиль, история, диапазоны, достижения, события, настройки) открываются компактными элементами.

## Приоритет визуального качества

- Мобильный игровой экран должен помещать стол, пять карт борда, карты героя, KONOR и три действия без перекрытий.
- Борд резервирует область на все пять карт; банк и фишки находятся выше борда.
- XP отображается компактно рядом со столом и использует единый профильный счётчик.
- Сохраняются украинский и английский языки, без технических fallback-сообщений для игрока.

## Приоритет обучения

- KONOR получает карты, борд, улицу, банк, линию действий и подтверждённые математические данные в корректном текстовом формате.
- Короткие инициативные реплики конкретны; расширенный разбор открывается отдельно.
- Mixed strategy и неопределённость не трактуются как автоматически неверное решение.

## Контроль и отчётность

- Отдельно измеряются покрытие исходной библиотеки из 10 000 ситуаций и покрытие действий, реально доступных пользователю.
- До публикации обязательны тесты легальности, EV-покрытия, 1 000 полных траекторий, сохранения прогресса, мобильной компоновки и локализации.
- Первоначальный план из 100 задач сохраняется, но эти требования имеют приоритет при конфликте.

## Текущий статус на момент фиксации

- Multiway payout-путь имеет отдельный переход к следующей раздаче (`1a63642`), 24 профильных теста проходят.
- Production-публикация этого изменения пока не выполнялась: предыдущая попытка `next build` зависла и была остановлена безопасно.
- Существующие пользовательские файлы и базы не изменялись.

## Первый реализованный этап P0/P1

- Префлоп-UI больше не предлагает свободный slider размера рейза или отдельный пользовательский all-in.
- Перед выбором действия выполняется проверка наличия рассчитанного терминального EV для текущего состояния; без него действия скрыты.
- Навигация игрового экрана сведена к двум входам: «Гра / Play» и «Префлоп / Preflop»; старые режимы остаются только внутренними правилами совместимости и не показываются пользователю.
- TypeScript, i18n и контрольные EV-тесты проходят.
- Если EV-узел ещё не готов, игрок получает локализованный безопасный `Skip situation`, а не зависший экран и не фиктивное решение.
- Quality gate: 62 test files / 400 tests passed; localization audit 117 files; preflop pack 10,000 unique IDs and strategic spots, invalid 0.
- `next build` снова дошёл до генерации Next artifacts, но командная сессия зависла без активного Node-процесса и была остановлена; публикация не выполнялась.
- `build:clean` теперь безопасно пытается удалить только `.next`/`.open-next`, затем карантинирует их при EPERM и продолжает; повторная сборка дошла до `next build`, но снова зависла после стартового banner без активного Node-процесса. Cloudflare deploy не запускался.
- `npm run verify:next-build` подтверждает готовые Next artifacts (`buildId=hbuTiqjPumt7Bx6czaokr`, server 189,944 bytes). `npm run cf:build` отдельно блокируется Windows/OpenNext временным каталогом (`ERR_UNSUPPORTED_DIR_IMPORT` при Node 26); это средовое ограничение, не ошибка игрового кода, поэтому публикация не выполнялась.
- После очистки только generated `.open-next` и запуска с writable temp-каталогом OpenNext build и deploy прошли успешно. Cloudflare version: `8f730478-b67e-4239-ad8e-5a0c48979041`; upload 5234.61 KiB / gzip 1066.55 KiB; startup 127 ms. DNS-проверка из текущего sandbox вернула `host unknown`, поэтому подтверждённым источником остаётся вывод Wrangler; пользовательский домен не изменялся.
- После компактного XP-этапа повторные OpenNext build и deploy прошли успешно. Cloudflare version: `9b7bc160-6426-45e6-8d36-6000a68aaa06`; upload 5234.70 KiB / gzip 1066.59 KiB; startup 101 ms.
- Карты борда в SVG увеличены с 28 до 42 units (пять карт сохраняют одну строку и читаемость на мобильном экране); тест `TableDiagram` 2/2 и TypeScript проходят. Опубликовано: `db2a1ebe-068d-43b5-93a6-37262147069c`; upload 5234.69 KiB / gzip 1066.59 KiB; startup 100 ms.
- Кнопки скорости ботов убраны из постоянного игрового потока и перенесены в компактный раскрываемый контрол с сохранением выбранного режима. Профильные тесты 6/6 и TypeScript проходят. Опубликовано: `dd1a012e-7d37-41ec-aad4-0b06d2644959`; upload 5234.74 KiB / gzip 1066.64 KiB; startup 103 ms.
- Панель активного босса свернута в компактный раскрываемый индикатор: прогресс, условия и описание доступны по нажатию, но не занимают экран во время решения. Профильные тесты 7/7 и TypeScript проходят. Опубликовано: `e0799047-e727-46e3-8a43-ead0bb122312`; upload 5234.80 KiB / gzip 1066.67 KiB; startup 135 ms.
- Постфлоп fallback без проверенного EV больше не показывает Fold/Call/Bet, отдельные размеры или slider: игрок получает локализованный безопасный пропуск, а ветка не оценивается как ошибка. Движок fallback сохранён, тесты 19/19 и TypeScript проходят. Опубликовано: `c5b10193-60be-413b-b160-c2017bf31095`; upload 5231.50 KiB / gzip 1066.09 KiB; startup 228 ms.
- Префлоп-кнопки теперь строятся из фактически рассчитанного набора EV-действий; Raise не показывается, если EV-модель содержит только Call/Fold. TypeScript и 5 EV-тестов проходят. Опубликовано: `3e4e6271-b116-4407-8561-97bdc90ed7ff`; upload 5231.63 KiB / gzip 1066.10 KiB; startup 225 ms.
- Техническая шапка игрового стола сокращена до компактного контекста `тип диапазона · количество игроков · турнирный стол`; длинное описание solver-ограничений убрано из постоянного viewport. TypeScript и i18n-тест 4/4 проходят. Опубликовано: `c31b03fa-69df-447c-8690-3e6607a6457e`; upload 5231.64 KiB / gzip 1066.09 KiB; startup 270 ms.

## EV coverage audit

- `audit:mtt-ev` reports 1,100 indexed Full Hands, 1,000 complete postflop hands, and 4,379 covered postflop decisions/actions with no audit errors; maximum reported exploitability is 0.49512017% of pot.
- The same audit reports only 50/1,100 covered preflop decision rows (100 actions). This is evidence that the original Full Hands library is not a complete preflop EV source; frequency-only rows must not be presented as numeric EV.
- The 10,000 training pack remains structurally valid (10,000 unique IDs and strategic spots, 0 invalid), but structural validity is intentionally reported separately from numeric EV coverage.

## Multiway EV-gating follow-up

- Multiway postflop fallback no longer exposes custom sizing, bet/raise/call/fold buttons, or an all-in choice when the branch has no verified EV.
- The user receives a localized non-graded skip action; terminal multiway payouts remain viewable and can advance to the next hand.
- TypeScript and 24 targeted tests pass after removing the unreachable free-sizing state and handler.
- Published stable Worker version `5ebd624f-c8d4-4309-b479-484ab504bd8b` from commit `754cd48`; upload 5225.12 KiB / gzip 1064.54 KiB, startup 120 ms.
- Mobile browser verification with cache-busting query `build=5ebd624f` displayed build stamp `754cd48`, two-mode navigation, compact speed control, and no preflop size slider in the fresh deployment. The older query URL served a stale cached UI and is not evidence of the current build.
- Localized card accessibility labels in commit `d51b98a`; published Worker version `11340285-e8c5-4cb5-a539-125b1c93af2e` displays `Твоя рука` in Ukrainian. Targeted tests: 6/6 plus TypeScript and localization audit.
- Commit `64a0847` propagates the selected language to Full Hand and standard trainer card labels; full gate passed (62 files / 400 tests, 10,000 unique spots). Published Worker version: `07727195-5d3a-4949-9bbf-2316ed2f0eb5`.
- Commit `0b08744` localizes the KONOR portrait accessibility label via i18n; TypeScript and targeted tests pass. Published Worker version: `52c50f35-ed1f-4bbe-99cb-4f43a6a1474e` (5225.49 KiB / gzip 1064.63 KiB, startup 114 ms).
- Commit `e8006ca` localizes Hand Trainer/Full Hand action prompts and status text; full gate passed (62 files / 400 tests, 10,000 unique spots). Published Worker version: `34e617e1-26b3-478a-bf24-d7ea540208d8` (5225.49 KiB / gzip 1064.62 KiB, startup 289 ms).
- Commit `e716906` localizes VerdictView grades, chart frequencies, explanations, and navigation controls; full gate passed. Published Worker version: `34d5e88f-09ba-4409-b32f-667078274898` (5225.49 KiB / gzip 1064.63 KiB, startup 113 ms).
- Commit `04dcded` removes the last dynamic/static postflop path that could execute `answerLegalWithoutSolverSize` without EV. Only indexed EV actions are enabled; no-EV branches provide a safe skip. Published Worker version: `f581ef47-f0b4-4b50-84ed-a56d9364bd9c` (5224.59 KiB / gzip 1064.26 KiB, startup 133 ms).

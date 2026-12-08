# SHARKY V3 — ночной план

## P0

- [x] Устранить отсутствие кнопки следующей раздачи после fallback-завершения.
- [~] Проверить все переходы улиц, борда, банков и all-in (10,000 deterministic heads-up trajectories и multiway postflop fallback покрыты тестами; исправлены порядок первого игрока и продолжение побочных банков после короткого all-in; полноценный UI E2E ещё нужен).
- [~] Провести 1000 полных симуляций и мобильный E2E-прогон (движок покрыт массовыми тестами; мобильный прогон частичный).

## P1

- [~] Динамические легальные ветви и произвольные сайзинги (явные Fold/Call/Raise/All-in, fallback sizing slider, postflop multiway sizing slider и legal actions готовы; полный NLHE tree и multiway postflop solver ещё ограничены).
- [x] Два основных режима Play/Preflop и компактная навигация.
- [~] Новый стол, центрирование board и полный набор портретов (стол и центрированный board готовы; SVG-портреты теперь имеют стабильные индивидуальные признаки для пула из 30 соперников, но полноценный художественный пакет ещё не полный).
- [~] Инициативный KONOR с конкретным постфлоп-контекстом (fallback теперь показывает фактические карты, борд, текстуру, pot odds/цену колла и ограничение EV; Groq/полный intervention цикл не входит в этот блок).

## P2

- [~] События, боссы, достижения и карьерные награды в основном цикле (события и XP подключены; боссы/достижения требуют дальнейшей игровой интеграции).
- [~] Классификация префлоп-сложности и приоритет пограничных ситуаций (добавлен классификатор на основе частот чарта и подключён к выдаче; полный аудит всех стратегических классов ещё продолжается).
- [~] Звуки, haptics и reduced-motion проверка (Telegram haptics и reduced-motion готовы; звуки пока не подключены).

## 2026-12-08 — режимные стековые профили

- [x] Академия и Poker Rush теперь стартуют в 6-max с разными эффективными стеками (40 BB и 10 BB соответственно).
- [x] Duel и Exam используют собственные стековые профили (25 BB и 30 BB); Career сохраняет стандартный tournament profile.
- [x] Профиль передаётся непосредственно в `startMttHand`, поэтому режимы меняют фактические pot-odds, доступные all-in ветви и решения, а не только подпись экрана.
- [x] Регрессия: 64 targeted теста MTT/multiway пройдены, TypeScript без ошибок.
- [x] Реальный heads-up Duel: 2 игрока BTN/BB, live engine без каталожного fallback, корректный SB/BB и browser smoke на опубликованной сборке.
- [x] Устранены stale async hand updates и подмена Duel префлоп-паком; опубликован deploy `64981c95-a6df-4b9a-89d0-7a60bbae37b3`.
- [x] Multiway payout интегрирован с chip ledger: showdown/uncontested settlement зачисляет выплаты в стеки и обнуляет pot/committed; добавлены conservation tests.

Инфраструктура Supabase/Groq в этот план не входит без отдельного запроса.

## 2026-12-08 — мобильная локализация игрового контекста

- [x] Локализованы подписи доступных сценариев (`open`, `vs-raise`, `vs-3bet`, `vs-4bet`, `vs-5bet`), `effective` и `All-in` для украинского интерфейса.
- [x] Заголовок игрового контекста теперь использует централизованный `t(...)`, поэтому в украинской версии не остаётся технического `open · ... BB effective`.
- [~] Остаточные английские названия режимов (`Duel`, `Poker Rush`) сохраняются как брендовые значения; полная E2E-аудитория всех экранов ещё продолжается.
- [x] Production preview опубликован на Cloudflare Worker version `742c2a4a-c3fb-4dee-b4db-1c3a9fae1db8`; cache-busting проверка показывает build `02622f6`.
- [x] Финальный quality gate: 61 test files / 378 tests, localization audit 117 файлов, preflop pack 10,000 уникальных стратегических ситуаций, invalid 0.
- [x] XP и профиль используют локализованные названия рангов; опубликован Worker version `5aa5d6a0-5a32-4a03-9463-4a04eb2c8b5c`.
- [x] Постфлоп fallback-соперники реагируют на собственные карты и готовую комбинацию без доступа к картам героя; опубликован Worker version `01764852-1b5d-4d24-ab26-ccdca93a1018`.
- [x] Корректирующие префлоп-ситуации сохраняются как выданные и больше не повторяются после перезапуска; опубликован Worker version `3ea70bed-fd7a-4ef0-aeca-f540c8251a6c`.
- [x] Визуально усилены фон игрового экрана, стол и карты без изменения игровой логики; опубликован Worker version `40e17032-30bc-4c01-a272-410e5c0d9589`.
- [x] Добавлена воспроизводимая проверка локальных Next.js production-артефактов (`npm run verify:next-build`).
- [x] XP после руки рассчитывается через проверенную модель качества решения, а не фиксированной наградой; опубликован Worker version `7bf954bd-97b9-4dd2-af52-97c3626c203e`.
- [x] Тематические события реально приоритизируют соответствующие тренировочные ситуации; опубликован Worker version `5de8bf68-72f2-4871-91b6-fe6d5493b898`.
- [x] Прогресс событий считается только по релевантным ситуациям; опубликован Worker version `0a30e260-df9e-4c22-8d94-d67cb3fbab6d`.

## 2026-12-08 — повторная проверка после multiway payout и событий

- [x] Повторно проверено полное распределение multiway-потов: основной банк, side-pot, split-pot и all-in без остатка в `pot`/`committed`; чиповый ledger сохраняется.
- [x] Повторно проверено отсутствие зависания после неоценённых игровых узлов: `npm run check` завершился успешно (61 файл / 381 тест).
- [x] Проверен 10,000-ситуационный префлоп-пак: 10,000 уникальных стратегических spots, 0 invalid; событие выбирает релевантные ситуации и не засчитывает unrelated-раздачи.
- [~] Полный браузерный Telegram E2E и художественный пакет 30 портретов остаются частично выполненными; текущая проверка не подтверждает их полное покрытие.
- [x] Ежедневні та тижневі завдання рахують прогрес за timestamp поточних дня/UTC-тижня; ключ тижня відокремлений від сусідніх тижнів.

## 2026-12-08 — локализация достижений

- [x] Описания достижений в профиле теперь приходят из локализованной модели `careerAchievements` для UA/EN; прогресс и условия не меняются.
- [x] Добавлен регрессионный тест, подтверждающий одинаковые идентификаторы/прогресс и разные локализованные тексты.
- [x] Коммит `fac83d0`; полная публикация требует следующего Cloudflare deploy после общего quality gate.

## 2026-12-08 — EV-gating multiway fallback

- [x] Удалены slider и кнопки действий из multiway-панели, когда для ветки нет проверенного EV; вместо этого показывается локализованный безопасный пропуск без оценки решения.
- [x] Удалены ставшие недостижимыми обработчики и состояние свободного multiway-сайзинга, чтобы интерфейс не мог предложить действие без EV.
- [x] TypeScript и профильные тесты: 24/24 (`mttPostflopFallback`, `mttPreflopEv`); массовые fallback-траектории по-прежнему проходят.
- [x] Quality gate и Cloudflare deploy: 62 test files / 400 tests, 10,000 unique strategic spots, invalid 0; Worker version `5ebd624f-c8d4-4309-b479-484ab504bd8b`.
- [x] Browser cache-busting check confirmed the published `/play?build=5ebd624f` serves build stamp `754cd48`; the prior cached `4cfe599` was only observed on the old query URL.
- [x] Ukrainian accessibility labels for hole cards and board now use `Твоя рука`/`Борд`; targeted localization tests pass and fresh mobile deployment shows the localized label.
- [x] Full Hand and standard trainer now pass the selected language to card labels as well; full quality gate remains green and Worker version `07727195-5d3a-4949-9bbf-2316ed2f0eb5` is published.
- [x] KONOR portrait accessibility label is localized through the central i18n dictionary; targeted tests pass and Worker version `52c50f35-ed1f-4bbe-99cb-4f43a6a1474e` is published.
- [x] Hand Trainer and Full Hand prompts now localize action instructions, hand completion, dealing status, showdown opponent and accessibility labels; full gate passed and Worker version `34e617e1-26b3-478a-bf24-d7ea540208d8` is published.
- [x] Verdict feedback now localizes grades, chart-frequency labels, explanations, and Continue/Next-hand controls; full gate passed and Worker version `34d5e88f-09ba-4409-b32f-667078274898` is published.
- [x] Dynamic/static postflop buttons now activate only for indexed EV actions; unpriced fallback actions are disabled and offer a localized safe skip. Full gate passed; Worker version `f581ef47-f0b4-4b50-84ed-a56d9364bd9c` is published.
- [x] Robust EV-gating now checks the actual three primary choices, so a node with partial numeric data cannot leave the player with disabled buttons and no recovery path. Commit `36d9f4e`; Worker version `a7f544c7-e6f6-498d-9c30-84ed0b50bc57` is published.
- [x] Profile and history moved into a compact secondary menu; primary navigation exposes only Play and Preflop. Commit `d8791d0`; Worker version `610f6483-ddcf-467a-8426-85136c34b0ee` is published.

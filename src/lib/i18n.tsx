'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Language = 'en' | 'ua'
type Params = Record<string, string | number>

const navTranslations = {
  ranges: { en: 'Ranges', ua: 'Діапазони' },
  play: { en: 'Play', ua: 'Грати' },
  history: { en: 'History', ua: 'Історія' },
  profile: { en: 'Profile', ua: 'Профіль' },
  gameSetup: { en: 'Game setup', ua: 'Налаштування гри' },
  format: { en: 'Format', ua: 'Формат' },
  players: { en: 'Players', ua: 'Гравці' },
  yourSeat: { en: 'Your seat', ua: 'Ваша позиція' },
  stack: { en: 'Stack', ua: 'Стек' },
  rangeType: { en: 'Range type', ua: 'Тип діапазону' },
  openSize: { en: 'Open size', ua: 'Розмір відкриття' },
  gameMode: { en: 'Game mode', ua: 'Режим гри' },
  cash: { en: 'Cash', ua: 'Кеш' },
  mtt: { en: 'MTT', ua: 'МТТ' },
  random: { en: 'Random', ua: 'Випадково' },
  preflop: { en: 'Preflop', ua: 'Префлоп' },
  fullHands: { en: 'Full hands', ua: 'Повні роздачі' },
} as const

const enCoach: Record<string, string> = {
  'coach.noev.specific': 'There is no measured EV for {{action}} on the {{street}} node. Use the visible board and betting line: compare {{action}} with {{preferred}} rather than treating one button as automatically correct.',
  'another legal line': 'another legal line', 'this decision': 'current',
  'coach.unavailable': 'This size matched the nearest saved Solver branch, not an exact line, so I can’t rate its frequency reliably. Keep going; the hand uses your actual chips.',
  'coach.shark': 'The supplied strategy selects {{action}} {{frequency}}% of the time in this spot.',
  'coach.shark.alternative': 'The supplied strategy selects {{action}} {{frequency}}% of the time; the most frequent line is {{preferred}} ({{preferredFrequency}}%).',
  'coach.barracuda': 'The supplied strategy gives {{action}} {{frequency}}% support in this spot.',
  'coach.barracuda.alternative': 'The supplied strategy gives {{action}} {{frequency}}% support; its most frequent choice is {{preferred}} ({{preferredFrequency}}%).',
  'coach.dolphin': 'A good, acceptable choice. Solver uses {{action}} {{frequency}}% of the time in its mixed strategy.',
  'coach.dolphin.alternative': 'A good, acceptable choice: {{action}} appears {{frequency}}% of the time. Solver more often chooses {{preferred}} ({{preferredFrequency}}%).',
  'coach.octopus': 'This is part of Solver’s mixed strategy, not a mistake: it keeps {{action}} at {{frequency}}%.',
  'coach.octopus.alternative': 'This is an accepted part of Solver’s mix, not a mistake: {{action}} appears {{frequency}}%. Solver more often chooses {{preferred}} ({{preferredFrequency}}%).',
  'coach.fish': 'Solver rarely uses {{action}} ({{frequency}}%). Review the choice: the more frequent line is {{preferred}} ({{preferredFrequency}}%).',
  'coach.fish.alternative': 'Solver barely supports {{action}} ({{frequency}}%). Consider {{preferred}}, which it selects {{preferredFrequency}}% of the time.',
  'coach.ev.good': 'Excellent: {{action}} is within {{loss}} BB of {{bestAction}} by chip EV. This spot is solved by value, not by a single “correct” button.',
  'Personal Coach': 'Personal Coach',
  'Training tournament · virtual opponents': 'Training tournament · virtual opponents',
  'Training tournament': 'Training tournament',
  'Training tournament complete. Your decisions have been saved for review.': 'Training tournament complete. Your decisions have been saved for review.',
  'This training tournament deck is complete. Start a new tournament cycle to review these hands again.': 'This training tournament deck is complete. Start a new tournament cycle to review these hands again.',
  'Start a new tournament cycle': 'Start a new tournament cycle',
  'Hands played': 'Hands played',
  'Correct decisions': 'Correct decisions',
  'Mixed decisions': 'Mixed decisions',
  'Review decisions': 'Review decisions',
  'Hero folds': 'Hero folds',
  'This is a training simulation, not an official tournament or a cash prize.': 'This is a training simulation, not an official tournament or a cash prize.',
  'coach.ev.close': '{{bestAction}} gains about {{loss}} BB more chip EV than {{action}} here. Review the line and its mix.',
  'coach.ev.leak': 'This action gives up {{loss}} BB of chip EV against {{bestAction}}. Check what the solver gains with that line.',
}

const ua: Record<string, string> = {
  'coach.noev.specific': 'Для {{action}} на вулиці {{street}} немає виміряного EV. Подивись на борд і лінію ставок: порівняй {{action}} з {{preferred}}, не вважаючи одну кнопку автоматично правильною.',
  'another legal line': 'інша дозволена лінія', 'this decision': 'поточній',
  'EV is unavailable for this decision.': 'EV для цього рішення недоступне.',
  'Decision EV': 'EV рішення', 'EV loss': 'Втрата EV', 'Best EV': 'Кращий EV', 'Your choice': 'Ваш вибір',
  'Chip EV · BB (no ICM)': 'Chip EV · BB (без ICM)', 'Model EV': 'Модельний EV',
  'coach.ev.good': 'Чудово: дія {{action}} відрізняється від {{bestAction}} лише на {{loss}} BB chip EV.',
  'Personal Coach': 'Персональний тренер',
  'Training tournament · virtual opponents': 'Навчальний турнір · віртуальні суперники',
  'Training tournament': 'Навчальний турнір',
  'Training tournament complete. Your decisions have been saved for review.': 'Навчальний турнір завершено. Твої рішення збережено для аналізу.',
  'This training tournament deck is complete. Start a new tournament cycle to review these hands again.': 'Колоду навчального турніру завершено. Почніть новий цикл, щоб переглянути ці роздачі ще раз.',
  'Start a new tournament cycle': 'Почати новий цикл турніру',
  'Hands played': 'Зіграно роздач',
  'Correct decisions': 'Правильні рішення',
  'Mixed decisions': 'Рішення у міксі',
  'Review decisions': 'Рішення для аналізу',
  'Hero folds': 'Фолди героя',
  'This is a training simulation, not an official tournament or a cash prize.': 'Це навчальна симуляція, а не офіційний турнір чи грошовий приз.',
  'coach.ev.close': '{{bestAction}} дає приблизно на {{loss}} BB більше chip EV, ніж {{action}}. Розберіть лінію та її частоту в міксі.',
  'coach.ev.leak': 'Ця дія втрачає {{loss}} BB chip EV порівняно з {{bestAction}}. Подивіться, що солвер отримує у кращій лінії.',
  'This hand is not a heads-up postflop spot with MTT ranges available.': 'Ця роздача не є хедз-ап постфлоп-ситуацією з доступними діапазонами МТТ.',
  'Building an experimental postflop strategy for this MTT hand…': 'Формуємо експериментальну постфлоп-стратегію для цієї роздачі МТТ…',
  'Precomputed MTT solver strategy': 'Попередньо розрахована стратегія solver МТТ',
  'This solver line is unavailable.': 'Ця лінія solver недоступна.',
  'All-in before the flop · result unavailable.': 'Олл-ін префлоп · результат недоступний.',
  'No continuing hands; all hands fold at this branch.': 'Немає рук для продовження; на цій гілці всі руки пасують.',
  'MTT Range Viewer': 'Перегляд діапазонів МТТ', 'Street': 'Вулиця', 'Supported situation': 'Доступна ситуація',
  'Range data': 'Дані діапазону', 'Data confidence': 'Достовірність даних', 'Exact exported Solver node': 'Точний експортований вузол Solver', 'Sparse archived observations': 'Розріджені архівні спостереження', 'Exact frequencies are available for the supported line.': 'Для підтриманої лінії доступні точні частоти.', 'Frequencies describe saved observations and are not a complete range.': 'Частоти описують збережені спостереження, а не повний діапазон.', 'Complete saved Solver spot': 'Повна ситуація Solver', 'Sampled MTT Full Hands': 'Вибіркові роздачі MTT Full Hands',
  'A complete postflop range is available only for Q♠ J♥ 2♥ in this exact spot. Use Sampled MTT Full Hands for recorded strategies on other boards; those ranges are sparse.': 'Повний постфлоп-діапазон доступний лише для Q♠ J♥ 2♥ у цій ситуації. Для інших бордів виберіть вибіркові записи MTT Full Hands — ці діапазони неповні.',
  'Flop board': 'Борд флопу', 'Only non-all-in hands with saved postflop Solver decisions are included.': 'Включено лише роздачі без олл-іну префлоп із збереженими постфлоп-рішеннями Solver.',
  'Loading saved MTT hand strategies…': 'Завантаження збережених стратегій МТТ…', 'Could not load saved MTT strategies.': 'Не вдалося завантажити збережені стратегії МТТ.',
  'Board and street': 'Борд і вулиця', 'Acting position': 'Позиція, що діє', 'Pot type': 'Тип банку', 'Pot size': 'Розмір банку',
  'Previous action line': 'Попередня лінія дій', 'Sparse saved samples: only hands present in the archived deals are shown. This is not a complete range for the selected spot.': 'Вибірка збережених роздач: показані лише руки з наявних записів. Це не повний діапазон для вибраної ситуації.',
  'No postflop actions before this node': 'До цього вузла постфлоп-дій не було', '{{street}} · {{position}} · {{pot}} BB pot': '{{street}} · {{position}} · банк {{pot}} BB',
  'observations': 'спостережень', 'Base': 'Базовий', 'Adapted': 'Адаптований', 'Difference': 'Різниця', 'Sparse postflop hand frequencies': 'Вибіркові частоти постфлоп-рук', 'Not observed in saved hands': 'Не зустрічалась у збережених роздачах',
  'Sampled strategy': 'Стратегія за вибіркою', 'No postflop Solver decisions are saved for this flop.': 'Для цього флопу постфлоп-рішень Solver не збережено.',
  'Real solver strategy · one exported MTT spot': 'Реальна стратегія solver · одна збережена ситуація МТТ',
  'BTN vs BB · heads-up single-raised pot · 17 BB effective · 5.5 BB flop pot · GTO': 'BTN проти BB · один рейз · 17 BB ефективний стек · банк флопу 5,5 BB · GTO',
  'Complete postflop ranges are currently available only for the exported Q♠ J♥ 2♥ flop. Other MTT boards and setups are not represented by this dataset.': 'Повні постфлоп-діапазони доступні лише для збереженого флопу Q♠ J♥ 2♥. Інші борди та налаштування МТТ у цьому наборі відсутні.',
  'Action line': 'Лінія дій', 'Restart from flop': 'Почати з флопу', 'Loading Solver range…': 'Завантаження діапазону Solver…',
  'Could not load Solver data.': 'Не вдалося завантажити дані Solver.', 'Solver combos': 'комбінацій Solver',
  'Postflop hand frequencies': 'Частоти постфлоп-рук', 'No Solver combos in this hand class': 'У Solver немає комбінацій цього класу',
  'Each cell averages the exported Solver frequencies across its actual suit combinations. Unlisted hands are shown as unavailable, not as a zero-frequency action.': 'У кожній клітинці усереднено частоти Solver за наявними комбінаціями мастей. Відсутні руки позначено як недоступні, а не як дію з нульовою частотою.',
  'Solver actions': 'Дії Solver', 'combos': 'комбінацій', 'Choose the next board card': 'Оберіть наступну карту борду', 'Chart legend': 'Легенда чарта', 'Available combinations': 'Доступні комбінації', 'Selected hand': 'Обрана рука', 'Postflop ranges': 'Постфлоп-діапазони', 'Open MTT postflop viewer': 'Відкрити перегляд постфлопу МТТ', 'Close MTT postflop viewer': 'Закрити перегляд постфлопу МТТ',
  'Board texture': 'Текстура борду', 'dry': 'сухий', 'dynamic': 'динамічний', 'monotone': 'монотонний', 'paired': 'парний', 'flush-draw': 'флеш-дро', 'straight-draw': 'стріт-дро',
  'No saved Solver continuation exists for this action line.': 'Для цієї лінії дій немає продовження у збережених даних Solver.',
  'Position': 'Позиція', 'The saved strategy is shown only when this position is the player to act in the selected line.': 'Стратегія показується лише тоді, коли ця позиція має діяти у вибраній лінії.',
  'This position is not acting in the selected line. Follow the Solver actions to its next decision.': 'Ця позиція не діє у вибраній лінії. Продовжте за діями Solver до її наступного рішення.',
  'POKER COACH': 'ПОКЕРНИЙ ТРЕНЕР', 'SHARKY poker coach portrait': 'Портрет покерного тренера SHARKY', 'GREEN': 'ЗЕЛЕНИЙ', 'YELLOW': 'ЖОВТИЙ', 'RED': 'ЧЕРВОНИЙ', 'Evaluation unavailable': 'Оцінку не визначено',
  'SHARK': 'АКУЛА', 'BARRACUDA': 'БАРАКУДА', 'DOLPHIN': 'ДЕЛЬФІН', 'OCTOPUS': 'ВОСЬМИНІГ', 'FISH': 'РИБА',
  'coach.unavailable': 'Цей розмір зіставлено з найближчою збереженою гілкою Solver, а не з точною лінією, тому надійно оцінити його частоту неможливо. Продовжуй — у роздачі враховано твої фактичні фішки.',
  'coach.shark': 'Надана стратегія обирає {{action}} у цій ситуації у {{frequency}}% випадків.',
  'coach.shark.alternative': 'Надана стратегія обирає {{action}} у {{frequency}}% випадків; найчастіша лінія — {{preferred}} ({{preferredFrequency}}%).',
  'coach.barracuda': 'Надана стратегія підтримує {{action}} у {{frequency}}% випадків.',
  'coach.barracuda.alternative': 'Надана стратегія підтримує {{action}} у {{frequency}}% випадків; найчастіший вибір — {{preferred}} ({{preferredFrequency}}%).',
  'coach.dolphin': 'Хороший і допустимий вибір. У змішаній стратегії Solver використовує {{action}} у {{frequency}}% випадків.',
  'coach.dolphin.alternative': 'Хороший і допустимий вибір: {{action}} має {{frequency}}%. Частіша альтернатива Solver — {{preferred}} ({{preferredFrequency}}%).',
  'coach.octopus': 'Це частина змішаної стратегії, а не помилка: Solver залишає {{action}} з частотою {{frequency}}%.',
  'coach.octopus.alternative': 'Це допустима частина змішаної стратегії, а не помилка: {{action}} має {{frequency}}%. Solver частіше обирає {{preferred}} ({{preferredFrequency}}%).',
  'coach.fish': 'Solver майже не використовує {{action}} ({{frequency}}%). Перевір ціну рішення: частіша стратегія — {{preferred}} ({{preferredFrequency}}%).',
  'coach.fish.alternative': 'Solver майже не підтримує {{action}} ({{frequency}}%). Спробуй {{preferred}}, який він обирає у {{preferredFrequency}}% випадків.',
  'New ratings will appear as you play. Older history is not reclassified.': 'Нові оцінки з’являтимуться під час гри. Стару історію не перекласифіковано.',
  'Evaluation available': 'Оцінку доступно', 'Play voice': 'Прослухати', 'Mute coach': 'Вимкнути звук тренера', 'Enable coach voice': 'Увімкнути голос тренера', 'Voice unavailable on this device.': 'На цьому пристрої озвучення недоступне.',
  'Decision ratings': 'Оцінки рішень', 'Ratings will appear when a verified decision-quality evaluator is available. Existing history has not been relabeled.': 'Оцінки з’являться, коли буде доступний перевірений оцінювач якості рішень. Історію не перекласифіковано.',
  'Not rated': 'Без оцінки', 'Recorded {{action}} · {{position}} · {{street}}.': 'Зафіксовано: {{action}} · {{position}} · {{street}}.', 'Recorded {{action}} · {{position}} · preflop.': 'Зафіксовано: {{action}} · {{position}} · префлоп.',
  'Player style': 'Стиль гри', 'developing': 'Гравець у розвитку', 'maniac': 'Маніяк', 'nit': 'Ніт', 'tag': 'ТАГ', 'lag': 'ЛАГ', 'fish': 'Риба', 'whale': 'Кит', 'calling_station': 'Колінг-стейшн', 'rock': 'Скеля', 'shark': 'Акула',
  'Play at least 100 decisions to reveal a style.': 'Зіграйте щонайменше 100 рішень, щоб визначити стиль.', 'Style is estimated from your saved action frequencies and updates as you play.': 'Стиль оцінюється за збереженими діями та оновлюється під час гри.',
  'History': 'Історія роздач', 'Hand history': 'Історія роздач', 'Replay this hand': 'Повторити цю роздачу', 'Could not replay this saved hand.': 'Не вдалося повторити збережену роздачу.', 'All available preflop situations have already been completed. Start a new training cycle to review them again.': 'Усі доступні префлоп-ситуації вже пройдено. Почніть новий цикл тренування, щоб повторити їх.',
  'Last 100 saved hands': 'Останні 100 збережених роздач', 'Loading history…': 'Завантаження історії…',
  'No hands saved yet.': 'Збережених роздач поки немає.', 'Not graded': 'Без оцінки',
  'All decisions correct': 'Усі рішення правильні', 'Mistakes found': 'Є помилки',
  'players': 'гравців', 'Board:': 'Борд:', 'Result:': 'Результат:', 'Actions ({{count}})': 'Рішення ({{count}})',
  'Open Konor Poker inside Telegram to view your history': 'Відкрийте Konor Poker у Telegram, щоб переглянути історію роздач.', 'Practice this decision again': 'Повторити це рішення',
  'Could not load hand history': 'Не вдалося завантажити історію роздач.', 'Could not load history': 'Не вдалося завантажити історію.',
  'History load failed': 'Не вдалося завантажити історію.',
  'Loading MTT': 'Завантаження діапазонів МТТ', 'ranges…': '…', 'MTT error': 'Помилка МТТ', 'Could not load MTT ranges.': 'Не вдалося завантажити діапазони МТТ.', 'Try again': 'Спробувати ще раз',
  'Ratings summarize how often saved strategy charts recommend your choices.': 'Оцінки показують, як часто збережені стратегічні діапазони рекомендують ваші рішення.',
  'MTT Trainer': 'Тренажер МТТ', 'Preflop uses MTT {{type}} charts. Heads-up hands outside the exported spot can try an experimental generated postflop solve.': 'Префлоп використовує діапазони МТТ {{type}}. Для хедз-ап роздач поза готовою бібліотекою доступний експериментальний постфлоп-розрахунок.',
  'Range type': 'Тип діапазону', 'Bot speed': 'Швидкість ботів', 'Normal': 'Звичайна', 'Fast': 'Швидка', 'Skip': 'Пропустити', 'Tap an opponent avatar to inspect notes and adaptive ranges.': 'Торкнися аватара суперника, щоб переглянути нотси й адаптований діапазон.', 'Adaptive range is unavailable until this opponent has enough relevant observations. The base chart remains unchanged.': 'Адаптований діапазон стане доступним після достатньої кількості релевантних спостережень за цим суперником. Базовий чарт не змінено.',
  'Opponent confidence': 'Достовірність спостережень', 'Low confidence': 'Низька достовірність', 'Developing confidence': 'Достовірність формується', 'Established confidence': 'Стабільна достовірність',
  'Bots act with a 2-second delay.': 'Боти ходять із затримкою 2 секунди.',
  'Bots show every action without a delay.': 'Боти показують кожну дію без затримки.',
  'Skip directly to your next decision.': 'Одразу перейти до вашого наступного рішення.',
  'Your position': 'Ваша позиція', 'Random position': 'Випадкова позиція',
  'Calculating MTT postflop…': 'Розрахунок постфлопу МТТ…', 'Loading solver decision…': 'Завантаження рішення solver…',
  'Postflop solver range': 'Діапазон solver на постфлопі',
  'Exact combo frequencies from this solver node. Check and Call are grouped as continuing; Bet, Raise and All-in are grouped as aggression.': 'Точні частоти комбінацій цього вузла solver. Check і Call об’єднано як продовження; Bet, Raise та All-in — як агресію.',
  'Solver opponent acting…': 'Хід суперника solver…', 'Postflop decision': 'Постфлоп-рішення',
  'Solver line complete': 'Лінію solver завершено', 'Solver spot unavailable': 'Ситуація solver недоступна', 'Hand finished': 'Роздачу завершено',
  'Your decision': 'Ваше рішення', 'Bots acting…': 'Боти ходять…', 'Waiting for action': 'Очікування дії',
  'BB pot': 'BB у банку', 'at table': 'за столом', 'in pot': 'у банку', 'folded': 'пас',
  'This solver line is for the GTO BTN vs BB 17 BB spot on Q♠ J♥ 2♥.': 'Ця лінія solver відповідає GTO-ситуації BTN проти BB зі стеком 17 BB на борді Q♠ J♥ 2♥.',
  'Correct': 'Правильно', 'Partly right': 'Частково правильно', 'Wrong': 'Неправильно',
  'confirmed opportunities': 'підтверджених можливостей', 'next situations': 'наступних ситуацій', 'Focus': 'Фокус',
  'You chose {{action}}. The solver’s most frequent action is {{expected}}.': 'Ви обрали {{action}}. Найчастіша дія за solver — {{expected}}.',
  'Continue this hand': 'Продовжити роздачу', 'Continue along solver line': 'Продовжити за лінією solver',
  'Generated MTT hand complete.': 'Згенеровану роздачу МТТ завершено.', 'Solver line complete.': 'Лінію solver завершено.',
  'The solver followed your choices to showdown. This trainer does not display the winner yet.': 'Solver пройшов вашу лінію до шоудауну. Цей тренажер поки не показує переможця.',
  'The solver followed your choices to a fold.': 'Solver пройшов вашу лінію до фолду.',
  'The hand reached showdown.': 'Роздача дійшла до шоудауну.',
  'The hand ended with a fold.': 'Роздача завершилася фолдом.',
  'The training line reached the end of the exported river tree. This limited solver data does not calculate the showdown winner.': 'Лінія тренування дійшла до кінця збереженого дерева ріверу. Ці обмежені дані solver не визначають переможця шоудауну.',
  'Postflop solver unavailable for this hand.': 'Постфлоп-solver недоступний для цієї роздачі.',
  'That legal action is outside this Solver line, so there is no matching continuation.': 'Ця дозволена дія відсутня в лінії Solver, тому продовження для неї немає.',
  'That action is legal, but this saved Solver line has no matching continuation or reliable strategy frequency.': 'Ця дія дозволена, але в збереженій лінії Solver немає відповідного продовження чи надійної частоти стратегії.',
  'Choose the action that best matches the {{type}} chart.': 'Оберіть дію, що найкраще відповідає діапазону {{type}}.',
  'Chart frequencies: Raise {{raise}}%, Call {{call}}%, Fold {{fold}}%.': 'Частоти діапазону: рейз {{raise}}%, кол {{call}}%, фолд {{fold}}%.',
  'Continue': 'Продовжити', 'MTT Chart': 'Діапазон МТТ', 'Solver opponent is choosing an action…': 'Суперник solver обирає дію…',
  'Loading the supported solver line…': 'Завантаження доступної лінії solver…', 'Hand over.': 'Роздачу завершено.', 'Next hand': 'Наступна роздача', 'Preparing hand…': 'Підготовка роздачі…',
  'MTT tournament trainer with GTO/PTO preflop ranges.': 'Тренажер турнірного покеру з префлоп-діапазонами GTO/PTO.',
  'Scenario': 'Сценарій', 'Hero position': 'Позиція героя', 'Villain position': 'Позиція суперника',
  'Quick range type': 'Швидкий вибір типу діапазону', 'Hover a hand for details': 'Наведіть на руку, щоб переглянути деталі',
  'No chart in your ranges covers this spot. Add an entry in Customize setup → Your ranges.': 'У ваших діапазонах немає цієї ситуації. Додайте запис у «Налаштування» → «Ваші діапазони».',
  'Could not load the built-in charts. {{error}}': 'Не вдалося завантажити вбудовані діапазони. {{error}}',
  'Loading charts…': 'Завантаження діапазонів…', 'The {{set}} set has no chart for this spot.': 'У наборі {{set}} немає діапазону для цієї ситуації.',
  'Preflop charts for study only. Frequencies in spots after the open are shown given that the hero reached that spot.': 'Префлоп-діапазони призначені для навчання. Частоти після відкриття показані за умови, що герой дійшов до цієї ситуації.',
  'MIT licensed. Contributions welcome.': 'Ліцензія MIT. Будемо раді вашим внескам.', 'Customize setup': 'Налаштувати гру',
  'RANGE SOURCE': 'ДЖЕРЕЛО ДІАПАЗОНІВ', 'Source': 'Джерело', 'Range source': 'Джерело діапазонів',
  'Built-in': 'Вбудовані', 'Your ranges': 'Ваші діапазони', 'GAME SETUP': 'НАЛАШТУВАННЯ ГРИ',
  'MTT stack depth.': 'Глибина стеку МТТ.', 'How solver strategies are simplified into a chart.': 'Як стратегії solver спрощені до діапазону.',
  'Open size.': 'Розмір відкриття.', 'THEME': 'ТЕМА', 'Select theme': 'Оберіть тему',
  'Game setup': 'Налаштування гри', 'Full hands are generated from the Cash 100bb PTO charts at a 6-max table.': 'Повні роздачі згенеровані за кеш-діапазонами PTO 100 BB для столу 6-max.',
  'Format': 'Формат', 'Your seat': 'Ваша позиція', 'Random': 'Випадково',
  'PTO charts play one action per hand, so every question has a single right answer. Mixed charts grade a less frequent action as partially correct.': 'У PTO кожна рука має одну дію, тому в кожному запитанні одна правильна відповідь. У змішаних діапазонах менш часта дія оцінюється як частково правильна.',
  'Flop strategy by hand': 'Стратегія флопу за руками', 'Not in range': 'Немає в діапазоні',
  'Hand range': 'Діапазон рук', 'Pot': 'Банк', 'Enter': 'Вхід',
  'Full hands': 'Повні роздачі', 'Single-raised': 'Один рейз', '3-bet pot': 'Банк із 3-бетом',
  'Dealing…': 'Роздаємо…', 'Chart': 'Діапазон', 'Solver': 'Solver',
  'Solver output for your whole range in this spot, averaged over suit combinations per hand. Your exact combo can differ.': 'Результат solver для всього діапазону в цій ситуації, усереднений за комбінаціями мастей кожної руки. Частота вашої точної комбінації може відрізнятися.',
  'Paste a JSON array of range entries. Each entry names a': 'Вставте JSON-масив записів діапазонів. Кожен запис містить',
  'Your ranges as JSON': 'Ваші діапазони у форматі JSON', 'Save ranges': 'Зберегти діапазони',
  'Load from file': 'Завантажити з файлу', 'Load current built-in set as template': 'Завантажити поточний вбудований набір як шаблон',
  'Profile': 'Профіль', 'Played hands': 'Зіграні роздачі',
  'Decision accuracy': 'Точність рішень', 'By position': 'За позицією', 'By street': 'За вулицею', 'Strengths and weaknesses': 'Сильні та слабкі сторони', 'Strongest observed area': 'Найсильніша підтверджена зона', 'Needs more practice': 'Потребує додаткової практики', 'Not enough observations yet': 'Поки недостатньо спостережень',
  'No profile data is available yet.': 'Дані профілю поки недоступні.', 'Open Konor Poker inside Telegram': 'Відкрийте Konor Poker у Telegram',
  'Your profile': 'Ваш профіль', 'Total decisions': 'Усього рішень', 'Partial decisions': 'Частково правильні',
  'Graded hands': 'Оцінені роздачі', 'Statistics are based on saved training results.': 'Статистика базується на збережених результатах тренувань.',
  'Profile data is available only inside Telegram.': 'Дані профілю доступні лише в Telegram.',
  'Could not load profile data': 'Не вдалося завантажити дані профілю.',
  'Could not calculate profile statistics': 'Не вдалося обчислити статистику профілю.',
  'No saved hands yet. Play a hand to start your statistics.': 'Збережених роздач поки немає. Зіграйте роздачу, щоб почати збирати статистику.',
  'Pages': 'Розділи', 'More': 'Ще',
  'All-in': 'Олл-ін', 'Your hand': 'Твоя рука', 'Board': 'Борд',
  'effective': 'ефективно', 'open': 'відкриття', 'vs-raise': 'проти рейзу', 'vs-3bet': 'проти 3-бету', 'vs-4bet': 'проти 4-бету', 'vs-5bet': 'проти 5-бету',
  'Hands': 'Роздачі', 'Decisions': 'Рішення', 'Accuracy': 'Точність', 'Username': 'Ім’я користувача',
  'Actions': 'Дії', 'Close': 'Закрити', 'Bet': 'Бет', 'Raise': 'Рейз', 'Call': 'Кол', 'Fold': 'Фолд', 'Check': 'Чек',
  'Tournament #{{number}} · Hand {{hand}}/{{count}}': 'Турнір №{{number}} · Роздача {{hand}}/{{count}}',
  'Virtual table · prepared opponent reads': 'Умовний стіл · підготовлені нотатки про опонентів',
  'You': 'Ви',
  'Saved action': 'Збережена дія', 'Hero folded': 'Герой скинув карти',
  'Preflop-complete': 'Префлоп завершено', 'Solver unsupported': 'Solver недоступний',
  'Flop': 'Флоп', 'Turn': 'Терн', 'River': 'Рівер', 'Unknown player': 'Гравець',
  'Loading MTT {{type}} ranges…': 'Завантаження діапазонів МТТ {{type}}…',
  '{{position}} to act': 'Хід {{position}}',
  '{{hero}} vs {{villain}} · generated flop{{message}}': '{{hero}} проти {{villain}} · згенерований флоп{{message}}',
  '{{hero}} vs {{villain}} · {{street}} · supported board Q♠ J♥ 2♥': '{{hero}} проти {{villain}} · {{street}} · підтримуваний борд Q♠ J♥ 2♥',
  '{{hero}} vs {{villain}} · {{street}} · supported board {{board}}': '{{hero}} проти {{villain}} · {{street}} · підтримуваний борд {{board}}',
  'Bet to {{amount}} BB': 'Бет до {{amount}} BB', 'Raise to {{amount}} BB': 'Рейз до {{amount}} BB',
  'Bet {{amount}}bb': 'Бет {{amount}} bb', 'Raise to {{amount}}bb': 'Рейз до {{amount}} bb',
  'All-in {{amount}}bb': 'Олл-ін {{amount}} bb', 'Call {{amount}}bb': 'Кол {{amount}} bb',
}

Object.assign(ua, {
  'Training mode': 'Режим тренування', 'Academy': 'Академія', 'Career': 'Кар’єра', 'Exam': 'Іспит', 'Exam mode hides Coach explanations until the hand is complete.': 'У режимі іспиту пояснення KONOR з’являться після завершення роздачі.',
  'Career progress': 'Прогрес кар’єри', 'next rank at': 'наступний ранг від', 'XP progress': 'Прогрес XP',
  'Verified EV loss': 'Підтверджена втрата EV', 'Rated decisions': 'Оцінені рішення', 'Recommended training': 'Рекомендоване тренування',
  'model_showdown': 'Відкриття карт', 'model_uncontested': 'Перемога без відкриття карт',
  'Tournament history': 'Історія турнірів', 'Tournament details': 'Деталі турніру', 'Not rated': 'Не оцінено', 'Review': 'Переглянути', 'No detailed Solver record': 'Немає детального запису Solver',
  'Achievements': 'Досягнення', 'First 50 hands': 'Перші 50 роздач', 'Quality decisions': 'Якісні рішення', 'Flop progress': 'Прогрес на флопі', 'Turn progress': 'Прогрес на терні', 'River progress': 'Прогрес на рівері', 'EV recovery': 'Відновлення EV',
  'Pages': 'Розділи', 'Quick range type': 'Швидкий вибір типу діапазону',
  'Range type': 'Тип діапазону', 'Range Type': 'Тип діапазону', 'Range source': 'Джерело діапазонів',
  'Scenario': 'Сценарій', 'Hero position': 'Позиція героя', 'Villain position': 'Позиція суперника',
  'Open': 'Відкриття', 'Facing a raise': 'Проти рейзу', 'Open vs 3-bet': 'Відкриття проти 3-бету',
  '3-bet vs 4-bet': '3-бет проти 4-бету', '4-bet vs 5-bet': '4-бет проти 5-бету',
  '{{hero}} Open': 'Відкриття {{hero}}', '{{hero}} vs {{villain}} Open': '{{hero}} проти відкриття {{villain}}',
  '{{hero}} Open vs {{villain}} 3-bet': 'Відкриття {{hero}} проти 3-бету {{villain}}',
  '{{hero}} Open vs 3-bet': 'Відкриття {{hero}} проти 3-бету',
  '{{hero}} 3-bet vs {{villain}} 4-bet': '3-бет {{hero}} проти 4-бету {{villain}}',
  '{{hero}} 3-bet vs 4-bet': '3-бет {{hero}} проти 4-бету',
  '{{hero}} 4-bet vs {{villain}} 5-bet': '4-бет {{hero}} проти 5-бету {{villain}}',
  'Facing all-in {{amount}}bb': 'Проти олл-іну {{amount}} bb',
  'Hover a hand for details': 'Наведіть на руку, щоб переглянути деталі',
  'No chart in your ranges covers this spot. Add an entry in Customize setup → Your ranges.': 'У ваших діапазонах немає цієї ситуації. Додайте запис у «Налаштувати гру» → «Ваші діапазони».',
  'Could not load the built-in charts. {{error}}': 'Не вдалося завантажити вбудовані діапазони. {{error}}',
  'Loading charts…': 'Завантаження діапазонів…', 'The {{set}} set has no chart for this spot.': 'У наборі {{set}} немає діапазону для цієї ситуації.',
  'Preflop charts for study only. Frequencies in spots after the open are shown given that the hero reached that spot.': 'Префлоп-діапазони призначені для навчання. Частоти після відкриття показані за умови, що герой дійшов до цієї ситуації.',
  'MIT licensed. Contributions welcome.': 'Ліцензія MIT. Будемо раді вашим внескам.',
  'RANGE SOURCE': 'ДЖЕРЕЛО ДІАПАЗОНІВ', 'Source': 'Джерело', 'Built-in': 'Вбудовані', 'Your ranges': 'Ваші діапазони',
  'GAME SETUP': 'НАЛАШТУВАННЯ ГРИ', 'Stack': 'Стек', 'MTT stack depth.': 'Глибина стеку МТТ.',
  'How solver strategies are simplified into a chart.': 'Як стратегії solver спрощені до діапазону.',
  'Open size': 'Розмір відкриття', 'Open size.': 'Розмір відкриття.', 'THEME': 'ТЕМА', 'Select theme': 'Оберіть тему',
  'Customize setup': 'Налаштувати гру', 'Table sounds': 'Звуки столу',
  'Players': 'Гравці', 'Format': 'Формат', 'Your seat': 'Ваша позиція', 'Random': 'Випадково',
  'Full hands are generated from the Cash 100bb PTO charts at a 6-max table.': 'Повні роздачі згенеровані за кеш-діапазонами PTO 100 BB для столу 6-max.',
  'PTO charts play one action per hand, so every question has a single right answer. Mixed charts grade a less frequent action as partially correct.': 'У PTO кожна рука має одну дію, тому в кожному запитанні одна правильна відповідь. У змішаних діапазонах менш часта дія оцінюється як частково правильна.',
  'Recommended.': 'Рекомендовано.',
  'One clear action for every hand, with mixed solver frequencies rounded to whichever option is played most. Robust against small differences in raise sizes.': 'Одна чітка дія для кожної руки; змішані частоти solver округлено до найчастішої дії. Стійкий до невеликих відмінностей у розмірі рейзу.',
  'Easiest to learn.': 'Найпростіший для вивчення.',
  'Fewer charts to memorise. Neighbouring positions share the same range, so you trade a little accuracy for a lot less to remember. Cash only.': 'Менше діапазонів для запам’ятовування. Сусідні позиції мають спільний діапазон: трохи менша точність, зате значно менше матеріалу. Лише кеш.',
  'For experienced players.': 'Для досвідчених гравців.',
  'Position-specific ranges with some marginal hands played at a 50/50 mix where the solver is close to indifferent. Cash only.': 'Окремі діапазони для позицій і змішана гра прикордонних рук 50/50 там, де solver майже байдужий до вибору. Лише кеш.',
  'Solver output.': 'Результат solver.',
  'Mixed frequencies for many hands. Hard to execute at the table, but useful for understanding which hands are close decisions.': 'Змішані частоти для багатьох рук. Їх складно відтворювати за столом, але вони допомагають зрозуміти прикордонні рішення.',
  'PTO': 'PTO', 'GTO': 'GTO', 'Pot': 'Банк', 'Built-in set': 'Вбудований набір',
  'Raise': 'Рейз', 'Call': 'Кол', 'Fold': 'Фолд', 'raise': 'рейз', 'call': 'кол', 'fold': 'фолд',
  'Classic': 'Класична', 'Neon': 'Неонова', 'classic theme': 'класична тема', 'neon theme': 'неонова тема',
})

interface LanguageContextValue {
  language: Language
  setLanguage: (language: Language) => void
  t: (key: string, params?: Params) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function translate(language: Language, key: string, params: Params = {}): string {
  let base = key in navTranslations
    ? navTranslations[key as keyof typeof navTranslations][language]
    : language === 'ua' ? ua[key] ?? key : enCoach[key] ?? key
  if (language === 'ua' && base === key) {
    const dynamic = [
      [/^Bet (.+)bb$/, 'Bet {{amount}}bb'],
      [/^Raise to (.+)bb$/, 'Raise to {{amount}}bb'],
      [/^All-in (.+)bb$/, 'All-in {{amount}}bb'],
      [/^Call (.+)bb$/, 'Call {{amount}}bb'],
    ] as const
    for (const [pattern, template] of dynamic) {
      const match = pattern.exec(key)
      if (match) { base = ua[template].replace('{{amount}}', match[1]); break }
    }
    const headlines: [RegExp, string][] = [
      [/^([A-Z0-9+]+) Open$/, '{{hero}} Open'],
      [/^([A-Z0-9+]+) vs ([A-Z0-9+]+) Open$/, '{{hero}} vs {{villain}} Open'],
      [/^([A-Z0-9+]+) Open vs ([A-Z0-9+]+) 3-bet$/, '{{hero}} Open vs {{villain}} 3-bet'],
      [/^([A-Z0-9+]+) Open vs 3-bet$/, '{{hero}} Open vs 3-bet'],
      [/^([A-Z0-9+]+) 3-bet vs ([A-Z0-9+]+) 4-bet$/, '{{hero}} 3-bet vs {{villain}} 4-bet'],
      [/^([A-Z0-9+]+) 3-bet vs 4-bet$/, '{{hero}} 3-bet vs 4-bet'],
      [/^([A-Z0-9+]+) 4-bet vs ([A-Z0-9+]+) 5-bet$/, '{{hero}} 4-bet vs {{villain}} 5-bet'],
      [/^([A-Z0-9+]+) vs ([A-Z0-9+]+) Open$/, '{{hero}} vs {{villain}} Open'],
      [/^Facing all-in (.+)bb$/, 'Facing all-in {{amount}}bb'],
    ]
    for (const [pattern, template] of headlines) {
      const match = pattern.exec(key)
      if (!match) continue
      const mapped = ua[template]
      if (mapped) {
        if (template.includes('{{hero}}')) base = mapped.replace('{{hero}}', match[1]).replace('{{villain}}', match[2] ?? '')
        else base = mapped.replace('{{amount}}', match[2] ?? match[1])
        break
      }
    }
    const subtitle = /^(Open|3-bet|4-bet|5-bet) (.+)bb$/.exec(key)
    if (subtitle) {
      const action = subtitle[1] === 'Open' ? 'Відкриття' : subtitle[1]
      base = `${action} ${subtitle[2]} bb`
    }
  }
  return base.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name] ?? `{{${name}}}`))
}

function telegramLanguage(): Language {
  // Ukrainian is the product default. Telegram's unrelated language codes
  // must not silently switch a first-time SHARKY user to English; English is
  // an explicit, persisted choice in the language toggle.
  return 'ua'
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>('ua')

  useEffect(() => {
    const saved = window.localStorage.getItem('konor-language')
    const initial = saved === 'en' || saved === 'ua' ? saved : telegramLanguage()
    setLanguageState(initial)
    document.documentElement.lang = initial === 'ua' ? 'uk' : 'en'
  }, [])

  function setLanguage(next: Language) {
    setLanguageState(next)
    window.localStorage.setItem('konor-language', next)
    document.documentElement.lang = next === 'ua' ? 'uk' : 'en'
  }

  const value: LanguageContextValue = {
    language,
    setLanguage,
    t: (key, params) => translate(language, key, params),
  }

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLanguage must be used inside LanguageProvider')
  return context
}

# Дизайн-система SHARKY

- Primary modes: только `Play`/`Гра` и `Preflop`/`Префлоп`.
- Палитра: глубокий синий фон, emerald/teal table, gold XP/rewards, red fold, green check/call, blue aggressive action, violet secondary panels.
- Игровой viewport: стол и пять board cards должны оставаться видимыми на 375–430 px; chips/pot выше board, hole cards возле hero, действия в нижней safe-area.
- KONOR — компактный персонажный диалог; расширенный анализ открывается отдельно и не перекрывает игровые действия.
- XP — единый профильный счётчик, компактный индикатор возле стола.
- UI strings come from the central UA/EN dictionary. Never add Russian or raw infrastructure errors.
- Support `prefers-reduced-motion`; animations must not gate game state transitions.

Before visual changes, verify mobile viewports 375×667, 390×844, 393×852 and 430×932 and keep before/after screenshots outside Git.

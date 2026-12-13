# Карта кода

| Область | Основные файлы |
|---|---|
| Игровой UI | `src/components/PlayPage.tsx`, `src/components/MttTrainer.tsx`, `src/components/TableDiagram.tsx` |
| Полный hand flow | `src/lib/mttHandSim.ts`, `src/lib/mttFullHands.ts` |
| Префлоп EV | `src/lib/mttPreflopEv.ts`, `src/lib/preflopApproxEv.ts`, `src/lib/mttEvIntegration.ts` |
| Постфлоп | `src/lib/mttPostflopFallback.ts`, `src/lib/postflop*` |
| Соперники и адаптация | `src/lib/intelligentOpponents.ts`, `src/lib/adaptiveRanges.ts`, `src/lib/opponentNotes.ts` |
| KONOR | `src/app/api/konor/coach/route.ts`, `src/lib/konorFallback.ts`, `src/lib/konor*` |
| Локализация | `src/lib/i18n.ts`, `src/lib/translations*` |
| XP/карьера | `src/lib/career*`, `src/lib/profile*`, `src/components/Profile*` |
| Данные | `public/mtt-preflop-v1/`, `public/mtt-full-hands/`, `src/data/` |
| Проверки | `scripts/audit-*.mjs`, `src/**/*.test.ts`, `vitest.config.ts` |
| Cloudflare | `open-next.config.ts`, `wrangler.jsonc`, `scripts/verify-cloudflare-build.mjs` |

Перед изменением ищите фактический символ через `rg`; не создавайте параллельный движок или вторую систему XP.

# SHARKY Cyber Poker — implementation pass 1

Branch isolated from EV work, based on 83b4e9d79a55b5b850774e59862965940789459f. No betting, EV, solver, persistence, database, production or dependency changes. Existing action callbacks and legal action visibility retained.

Implemented shared brand header and two-tab navigation (local Play/Preflop on the trainer, existing route navigation elsewhere), global cyber theme, larger board cards, pot moved above board, expandable side-pot ledger, locally bundled concept portraits for five named opponents and KONOR, profile/statistics/history/range/XP styling. Other opponent portraits retain legacy art until the full distinct roster is produced. The isolated experimental Model EV entry remains untouched in behavior.

This is a first implementation pass, not final art or verified production layout. Need browser screenshots of actual app on 375/390/430 CSS px, real all streets/actions, 6/8/9-max layouts and side pots, both languages, profile/history/empty states, reduced motion and accessibility. Need original high-resolution distinct portraits for remaining 25 named opponents and hero, expressive KONOR variants, and final density refinement. Do not merge until EV branch passes its release gate and UI review is approved.

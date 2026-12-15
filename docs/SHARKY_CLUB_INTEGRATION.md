# Club V3 integration — 2026-12-15

Base EV: e201add588dcc1c18151431b5b1d9bfd84e55951. UI source: 3cd64247f3573491c19662ef15c9791f750b4d9c. This integration copies only used UI assets/source. The latest mathematical engine, MttTrainer, workers, API and database logic stay unchanged. The coach preserves postflop Model EV provenance; the numeric alternatives are expanded by default. Review/profile distinguish estimated model loss from verified loss. History labels saved model loss and displays selected actions. No synthetic profile data. Existing browser fixture script remains intact.

CI is enabled on this isolated branch. Browser validation of the integrated build is outstanding: 375/390/430 widths, all streets, HU/multiway, side pots, opponent notes, two main tabs, profile/history/review, UA/EN, reduced motion, and all three sources of EV. Existing successful EV CI and fixture checks do not validate these newly combined files. No deployment or main update.

# SHARKY Math Engine V1 — license register

Этот файл фиксирует только материалы, которые были проверены для архитектурного
решения. Он не означает, что закрытые solver-базы или модели импортированы в
SHARKY.

## Existing Rust solver-service

- Движок `ucsandman/postflop` закреплён на commit, указанном в
  `solver-service/Cargo.toml`/`Cargo.lock`.
- Лицензия upstream-кода: MIT (см. `solver-service/THIRD-PARTY-NOTICES.md`).
- В SHARKY импортируются только канонические числовые результаты с provenance;
  upstream-код не переносится во frontend и не публикуется через Cloudflare.

## GTOpen research

- Репозиторий: <https://github.com/MatthewPDingle/GTOpen>.
- Код GTOpen заявлен под Apache-2.0; bundled/community dataset имеет отдельные
  условия CC BY 4.0 в документации проекта.
- GTOpen не клонировался в репозиторий SHARKY и его dataset не импортировался.
- Локальная интеграция ограничена исследованием архитектуры; числовые EV из
  GTOpen не выдаются и не смешиваются с Rust solver results.

## SHARKY result policy

- `exact`, `solver` и `model` — разные provenance-классы.
- Chart frequencies не являются EV.
- Model EV требует simulations, error bound и assumptions.
- Reviewed import требует явные kind/unit и при необходимости solver/version/model.
- Любые новые источники должны пройти отдельный license review до импорта.

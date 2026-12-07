# Legacy Factory (Prototype)

The TypeScript project under `factory/` is the preserved prototype Coding Task Factory. It was
originally built around SmartNFC material and was not wired into the final `ctf` CLI for this
submission. It is retained for history, comparison and reuse, but it does **not** generate, validate,
lint or report the shipped tasks.

The official Track 1 factory is `../pipeline/`:

- `pipeline/factory.py` — CLI (`doctor`, `generate`, `validate`, `lint`, `report`, `all`)
- `pipeline/taskfactory/` — catalog, generation, local Harbor-contract validation and reports
- `pipeline/tests/` — unit and shipped-package tests
- `pipeline/README.md` — factory documentation

The five tasks in `../tasks/` were generated exclusively by `pipeline/factory.py` with generation
manifest `../tasks/GENERATION_MANIFEST.json`, seed `pnc-innodata-2026`, and template list
`number-clamp,string-truncate,array-unique,date-add-days,map-invert`.

Nothing in `factory/` should be treated as evidence for the shipped tasks. The `factory/tools/`
Harbor export scripts are also historical; the Python pipeline emits the complete task packages
directly.

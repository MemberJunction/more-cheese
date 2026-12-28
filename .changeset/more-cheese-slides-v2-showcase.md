---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Upgrade all five saved ICF presentation decks (`metadata/artifacts/slides/*.json`, `metadata/artifacts/.presentations.json`) and the ICF Artisan Heritage Brand Kit (`config/brand-kit-assets/.brand-kit-assets.json`, `config/brand-kit-versions/.brand-kit-versions.json`) for MJ Slides v2 (`MemberJunction/MJ#8346`):

- **Brand Kit v2 paired surface-matched logos**: Updated both ICF Brand Kit logo assets (`ICF Primary Logo (For Light Surface)` and `ICF Reversed Logo (For Dark Surface)`) with crisp raster PNG URIs, populated `BrandKitVersion` v3 `AssetSnapshot`, and wired `Theme.LogoVariants: { ForLightSurface, ForDarkSurface }` across all five decks so dark Hero Covers, Section Dividers, and Full-Bleed slides render native white-and-gold ICF logos with zero backing pills while light/ivory slides render dark-ink logos.
- **64 / 64 slides at `✓ Optimal · 0 Overflow`**: Tightened on-canvas headlines, KPI labels, and executive copy while preserving full institutional detail in `SpeakerNotes`; converted all three roadmaps to canonical 4-node connected `Timeline` tracks; added dramatic `SectionHeader` dividers (`Visual.SectionOrdinal`) to eliminate repeated text layout runs; upgraded multi-item matrices to executive Markdown tables; and fixed all raw LaTeX tokens (`$R^2 = 0.312$` → `R² = 0.312`, `$R^2 = 0.884, p < 0.0001$` → `R² = 0.884, p < 0.0001`, `$a_w$` → `Aw`).
- **Live MJ Explorer guide screenshot refresh**: Replaced `docs/images/guide/28-mj-slides-conference-keynote.png` with a live MJ Explorer capture of the upgraded Q4 2026 Executive Board Review in MJ Slides v2 and updated `docs/SHOWCASE_GUIDE.md`.

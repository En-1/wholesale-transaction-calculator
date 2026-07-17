# Specification Quality Checklist: «Документ == экран» + шапка условий прайса (Фаза 4)

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-07-17
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- Спецификация опирается на источники истины: `docs/phase-4-task-spec.md` (части A–F, REQ-4.1..4.7),
  память `calc-opt-product-decisions` (решения №2, №4), `docs/refactoring-roadmap.md` (Фаза 4),
  `docs/architecture-review.md` (находки doc-recompute-divergence и др.).
- Спека — техническая (рефакторинг под golden-сеткой), актор «менеджер опта» и «разработчик»; поэтому
  часть критериев формулируется через инварианты кода/документа (это осознанно для фазы техдолга,
  как в фиче 009).
- **Открытый вопрос для `/speckit-plan`** (REQ-4.3): точный источник наценки/условия для шапки прайса —
  активный `globalPaymentTerm`/`activeGlobalTerm` + `НаценкаЦена`. Фиксируется в data-model; при
  неоднозначности — эскалация владельцу до реализации.
- Items marked incomplete require spec updates before `/speckit.clarify` or `/speckit.plan`.

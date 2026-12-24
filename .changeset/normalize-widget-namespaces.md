---
"@mj-biz-apps/more-cheese-ng": patch
---

Normalize the `Namespace` casing of the 5 runtime `Type = 'Widget'` rows in `config/components/.role-components.json` (and matching `Specification.namespace` fields in their widget specs and embedded dashboard dependency specs) from lowercase/kebab-case to PascalCase:

- `analytics/dashboards/kpi-cards` → `Analytics/Dashboards/KPICards`
- `analytics/dashboards/finance/kpi-cards` → `Analytics/Dashboards/Finance/KPICards`
- `components/kpi-cards` → `Components/KPICards`
- `analytics/charts/membership` → `Analytics/Charts/Membership`
- `analytics/charts/events` → `Analytics/Charts/Events`

Historical append-only SQL migrations and non-widget rows (`Form`, `Chart`, `Table`, `Dashboard`) are unchanged. `ExecutiveKpiRow` and `ExecutiveKPIRow` component names are also left unchanged because they are distinct Skip-generated components referenced directly as React JSX identifiers in separate dashboard specs.

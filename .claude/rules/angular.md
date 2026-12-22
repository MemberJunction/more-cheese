---
paths:
  - "packages/Angular/**"
---

# Angular

Loads when you open anything in `packages/Angular` — this app's MJExplorer
client bootstrap (`@mj-biz-apps/more-cheese-ng`).

Most of this package is CodeGen output under `src/lib/generated/`; see
[`generated-code.md`](generated-code.md) before editing there. Hand-written code
lives in `src/lib/custom/`.

## UI layering (L0→L4) & Desktop/Electron compatibility

More Cheese must stay compatible with both **MJ Explorer (web)** and **MJ Desktop (Electron)** as well as standalone Angular hosts:

| Layer | `"mjUILayer"` | Package / Scope | Rules |
|---|---|---|---|
| **L0** | `"runtime"` | `packages/Entities`, `packages/Server` (`more-cheese-entities`, `more-cheese-server`) | Pure TypeScript only — zero `@angular/*`, zero DOM, importable from Explorer, Electron, Node, and tests. |
| **L1** | `"widgets"` | Presentational Angular widgets (if split out) | Props in (`@Input()`), events out (`@Output()`), zero data access, zero navigation. |
| **L2** | `"widgets"` | Composite Angular widgets (if split out) | May read data via `ProviderToUse` only; emit intent events; zero `@angular/router` or `@memberjunction/ng-shared`. |
| **L3** | `"surface"` | `packages/Angular` (`@mj-biz-apps/more-cheese-ng`) | Explorer forms, form panels, and resources. Keep thin; navigate via `NavigationService` or `FormNavigationEvent` only. |
| **L4** | `"shell"` | Host applications (MJ Explorer web, **MJ Desktop / Electron**, standalone apps) | Owns routing, windowing, auth, and metadata providers. |

Desktop / Electron invariants for all client code here:
- **Never import or declare `@angular/router`** (`Router`, `ActivatedRoute`, `RouterModule`) — host shells own navigation; forms and panels emit `FormNavigationEvent` or call `NavigationService`.
- **Never mutate browser URLs or storage** (`window.location`, `history.pushState`, `localStorage`, `sessionStorage`) — persist user preferences via `UserInfoEngine`.
- **Always thread `ProviderToUse`** (`RunView.FromMetadataProvider(provider)`, `new RunQuery(provider)`) rather than assuming a single global provider.
- **Keep `"mjUILayer"` accurate** in every package's `package.json` (`"runtime"` for `Entities`/`Server`, `"surface"` for `Angular`).

## Standalone vs NgModule

- **Standalone** is preferred for new leaf components: dialogs, panels, widgets,
  lazy-loaded routes. Declare every dependency in the component's `imports`.
- **NgModules** for feature modules grouping many components, shared modules, and
  existing module-declared components — don't migrate for its own sake.
- Module-declared components must say `standalone: false` **explicitly** (Angular
  21 defaults to standalone). Never mix within one component, and follow the
  pattern already used in the package you're editing.

## Modern syntax — required for new code

- `@if` / `@for` / `@switch`, not `*ngIf` / `*ngFor`. The old ones are a
  deprecated direction, and `@for` is dramatically faster.
- `inject()` over constructor DI for new components.
- `@Input()`s needing reactive behavior use the **getter/setter pattern** for
  precise change detection, not `ngOnChanges`.
- `ExpressionChangedAfterItHasBeenCheckedError`: inject `ChangeDetectorRef` and
  call `cdr.detectChanges()` after programmatic view changes. Prefer
  `Promise.resolve().then()` over `setTimeout` for microtask timing.

## MJ component conventions

- UI controls come from **`@memberjunction/ng-ui-components`** (`mjButton`,
  `mj-dialog`, `mj-dropdown`, `mj-switch`, …) — not Kendo, PrimeNG, or Material.
  Grids: AG Grid. Splitters: `angular-split`. Icons: Font Awesome.
- Loading states use **`<mj-loading>`** from `@memberjunction/ng-shared-generic`,
  never a custom spinner.
- Dialog buttons: **confirm/submit LEFT, cancel RIGHT**.
- Any `BaseResourceComponent` subclass **must** call `this.NotifyLoadComplete()`
  when its initial load finishes, or the app loading screen hangs forever on
  direct-URL navigation. (`BaseDashboard` handles this for you.)

## Custom entity forms

To override a generated form, **extend the generated form class** — not
`BaseFormComponent` directly — and register with
`@RegisterClass(BaseFormComponent, '<Entity Name>')`. The import dependency is
what guarantees your registration lands after, and therefore outranks, the
generated one. Wrap form content in `<mj-record-form-container>`, not a raw
`<mj-form-toolbar>`: the container owns the History, Tags, and List panels.

## Design tokens — no hardcoded colors

Every color in component CSS uses a semantic `--mj-*` token
(`--mj-text-primary`, `--mj-bg-surface`, `--mj-border-default`,
`--mj-brand-primary`, `--mj-status-error`, …). Hardcoded hex breaks dark mode and
white-labeling. Translucent variants via
`color-mix(in srgb, var(--mj-brand-primary) 10%, transparent)`.

Never use primitive tokens (`--mj-color-neutral-*`) in components — they don't
adapt to dark mode. Acceptable hardcoded exceptions: SVG data URIs, code-editor
backgrounds, categorical chart palettes, `rgba(255,255,255,x)` overlays, and
`var(…, fallback)` fallbacks. The full token table lives in MJ's `_tokens.scss`.

This rule governs `packages/Angular` only. The `.css` under `website/assets/` is
a standalone static marketing site with no MJ token system — see
`npm run build:site`.

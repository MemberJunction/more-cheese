# More Cheese — Agent Instructions

[`CLAUDE.md`](CLAUDE.md) is the authoritative development guide for this repository (`MemberJunction/more-cheese`, the International Cheese Federation MemberJunction Open App). Read it first.

> **Note for non-Claude agents (Antigravity, Gemini CLI, Codex, etc.):**
> Only Claude Code auto-injects `.claude/rules/*.md` when opening matching files. **You MUST explicitly read the matching `.claude/rules/*.md` file(s)** listed in [`CLAUDE.md`](CLAUDE.md)'s routing table before editing files in those paths.

---

## Critical Rules (Always Active)

1. **No commits or destructive git operations without explicit approval.** Never run `git checkout -- <file>`, `git restore`, or `git reset --hard` without approval.
2. **Feature branches cut from `next` and track `origin/<same-name>`.** Never push to `next` or `main`. PRs target `next`.
3. **Single-copy invariant.** `@memberjunction/*` and sibling `@mj-biz-apps/*` packages are `peerDependencies` (caret or bounded ranges), never hard `dependencies`. Never run `npm install` inside a subfolder of a linked MJ workspace.
4. **Linked MJ wiring stays local-only.** Never commit local wiring edits to the parent MJ repo.
5. **L0→L4 UI Layering & Desktop/Electron Compatibility.** Keep More Cheese permanently compatible with both MJ Explorer (web) and **MJ Desktop (Electron)**:
   - **L0 (`"mjUILayer": "runtime"`)** — `packages/Entities` (`@mj-biz-apps/more-cheese-entities`) & `packages/Server` (`@mj-biz-apps/more-cheese-server`): pure TypeScript, zero `@angular/*`, zero DOM.
   - **L1 / L2 (`"mjUILayer": "widgets"`)** — reusable presentational & composite Angular widgets: `@Input()`/`@Output()` contracts, data access strictly via `ProviderToUse`, zero `@angular/router` or `@memberjunction/ng-shared`.
   - **L3 (`"mjUILayer": "surface"`)** — `packages/Angular` (`@mj-biz-apps/more-cheese-ng`): entity forms, form panels, and resources; zero `@angular/router`; navigate via `NavigationService` or `FormNavigationEvent`.
   - **L4 (`"mjUILayer": "shell"`)** — host shells (MJ Explorer web, MJ Desktop / Electron, standalone apps) own routing, windowing, auth, and providers.
   - Never import `@angular/router`, never touch `window.location`/`history.pushState`, never use `localStorage`/`sessionStorage` (persist preferences via `UserInfoEngine`), and always pass `ProviderToUse` to `RunView`/`RunQuery`.

---

## Path-Scoped Rules (Read Before Editing Matching Files)

| Rule | Scope |
|---|---|
| [`.claude/rules/angular.md`](.claude/rules/angular.md) | `packages/Angular/**` — L0→L4 & Desktop/Electron compat, standalone/NgModule, modern syntax, MJ UI components, forms, design tokens |
| [`.claude/rules/mj-data-access.md`](.claude/rules/mj-data-access.md) | `**/*.ts` — `Metadata`, `RunView`/`RunViews`, provider scoping, `UserInfoEngine`, caching |
| [`.claude/rules/typescript-style.md`](.claude/rules/typescript-style.md) | `**/*.ts` — no `any`, no `.Get()`/`.Set()`, field-derived types, no re-exports, `BaseSingleton` |
| [`.claude/rules/generated-code.md`](.claude/rules/generated-code.md) | `packages/*/src/generated/**` — never hand-edit CodeGen output |
| [`.claude/rules/migrations.md`](.claude/rules/migrations.md) | `migrations/**`, `migrations-teardown/**` — never edit applied migrations, naming, UUIDs |
| [`.claude/rules/metadata-sync.md`](.claude/rules/metadata-sync.md) | `generated/**`, `config/**` — `mj sync push` workflow, ICF seed conventions |
| [`.claude/rules/changesets.md`](.claude/rules/changesets.md) | `.changeset/**` — fixed `@mj-biz-apps/*` group, bump levels (`minor` for migrations/seeds, `patch` otherwise) |
| [`.claude/rules/repo-gates.md`](.claude/rules/repo-gates.md) | `scripts/*.mjs`, `.github/**` — DB-free CI gates and specs |

## Local Verification Gates (No DB Required)

```sh
npm run test:gates
npm run check:claude-md
npm run lint:peer-ranges
node .github/scripts/check-dependency-model.mjs
npm run lint:migrations && npm run lint:distribution && npm run check:ownership
```

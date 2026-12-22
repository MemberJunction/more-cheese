---
"@mj-biz-apps/more-cheese-entities": patch
"@mj-biz-apps/more-cheese-server": patch
"@mj-biz-apps/more-cheese-ng": patch
---

Remove unused `@angular/router` from `@mj-biz-apps/more-cheese-ng` `peerDependencies` (zero imports across `packages/Angular/src/`), declare `"mjUILayer"` on `@mj-biz-apps/more-cheese-ng` (`"surface"`), `@mj-biz-apps/more-cheese-entities` (`"runtime"`), and `@mj-biz-apps/more-cheese-server` (`"runtime"`), and document L0→L4 UI layering and MJ Desktop / Electron compatibility rules in `CLAUDE.md`, `.claude/rules/angular.md`, and `AGENTS.md`.

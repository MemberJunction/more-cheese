#!/usr/bin/env node
/**
 * Copies non-TypeScript runtime assets into `@mj-biz-apps/more-cheese-server` build outputs:
 *   1. `src/loom-inbox-core.mjs` + `src/loom-inbox-core.d.mts` -> `dist/`
 *   2. Baseline Unified Inbox fixtures from `../../data/inbox/` -> `inbox-fixtures/`
 *      (clean copy of the 5 static JSON files only — never transient `.chunks/` or `.append.ndjson`)
 *   3. ICF Workflow Safe Preview fixtures from `../../data/workflows/icf-preview-fixtures.json`
 *      -> `workflow-fixtures/icf-preview-fixtures.json`
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(scriptsDir, '..');
const repoRoot = path.resolve(pkgRoot, '..', '..');

const distDir = path.join(pkgRoot, 'dist');
fs.mkdirSync(distDir, { recursive: true });

for (const coreFile of ['loom-inbox-core.mjs', 'loom-inbox-core.d.mts']) {
    const src = path.join(pkgRoot, 'src', coreFile);
    const dst = path.join(distDir, coreFile);
    if (!fs.existsSync(src)) {
        throw new Error(`Missing required source file: ${src}`);
    }
    fs.copyFileSync(src, dst);
}

const repoInboxDir = path.join(repoRoot, 'data', 'inbox');
const pkgFixturesDir = path.join(pkgRoot, 'inbox-fixtures');
const staticFiles = [
    'manifest.json',
    'semantic-mentions.plan.json',
    'collaboration-wiring.json',
    'demo.user@morecheese.org.json',
    'members@morecheese.org.json',
];

if (fs.existsSync(repoInboxDir)) {
    fs.rmSync(pkgFixturesDir, { recursive: true, force: true });
    fs.mkdirSync(pkgFixturesDir, { recursive: true });
    for (const fileName of staticFiles) {
        const src = path.join(repoInboxDir, fileName);
        if (!fs.existsSync(src)) {
            throw new Error(`Missing required inbox fixture file: ${src}`);
        }
        fs.copyFileSync(src, path.join(pkgFixturesDir, fileName));
    }
}

const repoWorkflowFixture = path.join(repoRoot, 'data', 'workflows', 'icf-preview-fixtures.json');
const pkgWorkflowFixturesDir = path.join(pkgRoot, 'workflow-fixtures');
if (fs.existsSync(repoWorkflowFixture)) {
    fs.rmSync(pkgWorkflowFixturesDir, { recursive: true, force: true });
    fs.mkdirSync(pkgWorkflowFixturesDir, { recursive: true });
    fs.copyFileSync(repoWorkflowFixture, path.join(pkgWorkflowFixturesDir, 'icf-preview-fixtures.json'));
}

const repoRecordDigestFixture = path.join(repoRoot, 'data', 'record-digests', 'icf-record-digests-demo.json');
const pkgRecordDigestFixturesDir = path.join(pkgRoot, 'record-digest-fixtures');
if (!fs.existsSync(repoRecordDigestFixture)) {
    throw new Error(`Missing required Record Digests fixture file: ${repoRecordDigestFixture}`);
}
fs.rmSync(pkgRecordDigestFixturesDir, { recursive: true, force: true });
fs.mkdirSync(pkgRecordDigestFixturesDir, { recursive: true });
fs.copyFileSync(repoRecordDigestFixture, path.join(pkgRecordDigestFixturesDir, 'icf-record-digests-demo.json'));

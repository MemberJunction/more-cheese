/**
 * Specs for validate-inbox-demo.mjs — verifies clean repo pass, missing directory error,
 * and negative specs proving the gate rejects unknown orders/renewals/deals/contracts/orgs,
 * broken entityResolverTargets, dead MJCollaboration SpaceIDs, unseeded rule categories,
 * person-to-organization contradictions, calendar conflicts, and leaked secrets.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateInboxDemoDataset } from './validate-inbox-demo.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'validate-inbox-demo.mjs');
const REPO_ROOT = path.resolve(path.dirname(SCRIPT), '..');

/**
 * Create a lightweight throwaway copy of `data/inbox/` with symlinked `generated/` and
 * `data/spaces/` / `data/ruleset/` so negative tests run full canonical cross-checks fast.
 */
function makeTempRepoCopy(opts = { includeCanonical: true }) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-inbox-demo-'));
    fs.cpSync(path.join(REPO_ROOT, 'data', 'inbox'), path.join(tmp, 'data', 'inbox'), { recursive: true });
    if (opts.includeCanonical) {
        fs.symlinkSync(path.join(REPO_ROOT, 'data', 'spaces'), path.join(tmp, 'data', 'spaces'));
        fs.symlinkSync(path.join(REPO_ROOT, 'data', 'ruleset'), path.join(tmp, 'data', 'ruleset'));
        const genTmp = path.join(tmp, 'generated');
        fs.mkdirSync(genTmp, { recursive: true });
        for (const entry of fs.readdirSync(path.join(REPO_ROOT, 'generated'))) {
            fs.symlinkSync(path.join(REPO_ROOT, 'generated', entry), path.join(genTmp, entry));
        }
    }
    return tmp;
}

test('missing data/inbox directory fails cleanly with actionable error', () => {
    const emptyRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-inbox-empty-'));
    try {
        const res = validateInboxDemoDataset(emptyRoot);
        assert.equal(res.ok, false);
        assert.match(res.errors[0], /Missing inbox fixture directory/);
        const cli = spawnSync(process.execPath, [SCRIPT, emptyRoot], { encoding: 'utf8' });
        assert.equal(cli.status, 1);
    } finally {
        fs.rmSync(emptyRoot, { recursive: true, force: true });
    }
});

test('valid fixture bundle passes direct call and CLI exit code 0', () => {
    const res = validateInboxDemoDataset(REPO_ROOT);
    assert.equal(res.ok, true, res.errors.join('\n'));
    assert.ok(res.summary.spanDays >= 120);
    assert.equal(res.summary.inboxCategories, 4);
    assert.equal(res.summary.resolverTargets, 11);
    const cli = spawnSync(process.execPath, [SCRIPT, REPO_ROOT], { encoding: 'utf8' });
    assert.equal(cli.status, 0, cli.stderr);
    assert.match(cli.stdout, /Unified Inbox demo dataset valid/);
});

test('violation: removing calendar conflict and leaking secret token fails gate', () => {
    const tmp = makeTempRepoCopy();
    try {
        const demoPath = path.join(tmp, 'data', 'inbox', 'demo.user@morecheese.org.json');
        const state = JSON.parse(fs.readFileSync(demoPath, 'utf8'));
        for (const evt of state.Events) {
            delete evt.ConflictsWithEventIDs;
        }
        state.Messages[0].Body += ' leaked ghp_1234567890abcdefghij123456';
        fs.writeFileSync(demoPath, JSON.stringify(state, null, 2), 'utf8');

        const res = validateInboxDemoDataset(tmp);
        assert.equal(res.ok, false);
        assert.ok(res.errors.some((e) => /calendar scheduling conflict/i.test(e)));
        assert.ok(res.errors.some((e) => /Potential real secret/i.test(e)));
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('violation: unknown order, renewal, deal, contract, and member codes fail canonical cross-check', () => {
    const tmp = makeTempRepoCopy();
    try {
        const demoPath = path.join(tmp, 'data', 'inbox', 'demo.user@morecheese.org.json');
        const state = JSON.parse(fs.readFileSync(demoPath, 'utf8'));
        state.Messages[0].Body +=
            '\nCross-ref ORDER-99999, Renewal #R-999, deal ICF-SPN-2026-999, contract CTR-ICF-SPN-2026-999, member ICF-999999.';
        fs.writeFileSync(demoPath, JSON.stringify(state, null, 2), 'utf8');

        const res = validateInboxDemoDataset(tmp);
        assert.equal(res.ok, false);
        assert.ok(res.errors.some((e) => e.includes('ORDER-99999')));
        assert.ok(res.errors.some((e) => e.includes('R-999')));
        assert.ok(res.errors.some((e) => e.includes('ICF-SPN-2026-999')));
        assert.ok(res.errors.some((e) => e.includes('CTR-ICF-SPN-2026-999')));
        assert.ok(res.errors.some((e) => e.includes('ICF-999999')));
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('violation: missing canonical organization (Fromagerie Saint-Clair) fails gate', () => {
    const tmp = makeTempRepoCopy();
    try {
        const orgDir = path.join(tmp, 'generated', 'organizations');
        fs.unlinkSync(orgDir);
        fs.cpSync(path.join(REPO_ROOT, 'generated', 'organizations'), orgDir, { recursive: true });
        const orgFile = path.join(orgDir, '.organizations.json');
        const rows = JSON.parse(fs.readFileSync(orgFile, 'utf8')).filter(
            (r) => r.fields?.Name !== 'Fromagerie Saint-Clair',
        );
        fs.writeFileSync(orgFile, JSON.stringify(rows, null, 2), 'utf8');

        const res = validateInboxDemoDataset(tmp);
        assert.equal(res.ok, false);
        assert.ok(res.errors.some((e) => /Fromagerie Saint-Clair/.test(e)));
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('violation: person-to-organization contradiction fails gate (wrong employer or active org for Danielle)', () => {
    const tmp = makeTempRepoCopy();
    try {
        const demoPath = path.join(tmp, 'data', 'inbox', 'demo.user@morecheese.org.json');
        const state = JSON.parse(fs.readFileSync(demoPath, 'utf8'));

        // Attribute Elena Rodriguez to Orchardmere Cheese & Provisions (contradicts Crowfeather Creamery)
        const elenaMsg = state.Messages.find((m) => m.From === 'elena.rodriguez.000101@lakemail.example');
        elenaMsg.Body = elenaMsg.Body.replace('Crowfeather Creamery · Chair', 'Orchardmere Cheese & Provisions · Chair');

        // Attribute Danielle Okafor as currently employed at Mistlebrook Dairy (her relationship ended 2025-12-31)
        const danielleMsg = state.Messages.find((m) => m.From === 'danielle.okafor.000103@mailhaven.example');
        danielleMsg.Body = danielleMsg.Body.replace(
            'Independent Assistant Cheesemaker (formerly Mistlebrook Dairy)',
            'Assistant Cheesemaker, Mistlebrook Dairy',
        );

        fs.writeFileSync(demoPath, JSON.stringify(state, null, 2), 'utf8');

        const res = validateInboxDemoDataset(tmp);
        assert.equal(res.ok, false);
        assert.ok(
            res.errors.some((e) => e.includes('Elena Rodriguez') && e.includes('Orchardmere Cheese & Provisions')),
            `Expected Elena org contradiction error, got: ${res.errors.join('\n')}`,
        );
        assert.ok(
            res.errors.some((e) => e.includes('Danielle Okafor') && e.includes('Mistlebrook Dairy')),
            `Expected Danielle active-org contradiction error, got: ${res.errors.join('\n')}`,
        );
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('violation: broken entityResolverTargets, dead MJCollaboration SpaceIDs, and unseeded rule category fail gate', () => {
    const tmp = makeTempRepoCopy();
    try {
        const manifestPath = path.join(tmp, 'data', 'inbox', 'manifest.json');
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

        manifest.accounts.find((a) => a.driverClass === 'MJCollaboration').syncPolicy.SpaceIDs = [
            '2AB41022-8DBD-58FA-9809-BC68941CE332',
        ];
        manifest.inboxRules[0].actions.CategoryName = 'Unseeded Phantom Category';
        manifest.entityResolverTargets = [
            { EntityName: 'MJ_BizApps_Common: People', DisplayField: 'FullName', CodeField: 'Email' },
            { EntityName: 'MJ_BizApps_Orders: Orders', DisplayField: 'OrderNumber', CodeField: 'OrderNumber' },
            { EntityName: 'MJ_BizApps_Common: Courses', DisplayField: 'Name' },
        ];
        fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

        const res = validateInboxDemoDataset(tmp);
        assert.equal(res.ok, false);
        assert.ok(res.errors.some((e) => /unsupported SpaceIDs/.test(e)));
        assert.ok(res.errors.some((e) => /Unseeded Phantom Category/.test(e)));
        assert.ok(res.errors.some((e) => /MJ_BizApps_Orders: Orders/.test(e)));
        assert.ok(res.errors.some((e) => /MJ_BizApps_Common: Courses/.test(e)));
        assert.ok(res.errors.some((e) => /DisplayField='DisplayName'/.test(e)));
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

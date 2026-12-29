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
import {
    loadCanonicalRecordsByEntity,
    resolveRequiredT0Entities,
    validateInboxDemoDataset,
} from './validate-inbox-demo.mjs';
import { runLoomInboxTicks } from './loom-append-inbox.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'validate-inbox-demo.mjs');
const REPO_ROOT = path.resolve(path.dirname(SCRIPT), '..');
const STATIC_INBOX_FILES = [
    'manifest.json',
    'semantic-mentions.plan.json',
    'collaboration-wiring.json',
    'demo.user@morecheese.org.json',
    'members@morecheese.org.json',
];

/**
 * Create a lightweight throwaway copy of `data/inbox/` static baseline files with symlinked
 * `generated/`, `config/`, and `data/spaces/` / `data/ruleset/` so tests run full canonical
 * cross-checks fast without depending on any committed `.chunks/` state.
 */
function makeTempRepoCopy(opts = { includeCanonical: true }) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-inbox-demo-'));
    fs.mkdirSync(path.join(tmp, 'data', 'inbox'), { recursive: true });
    for (const fileName of STATIC_INBOX_FILES) {
        fs.copyFileSync(
            path.join(REPO_ROOT, 'data', 'inbox', fileName),
            path.join(tmp, 'data', 'inbox', fileName),
        );
    }
    if (opts.includeCanonical) {
        fs.symlinkSync(path.join(REPO_ROOT, 'data', 'spaces'), path.join(tmp, 'data', 'spaces'));
        fs.symlinkSync(path.join(REPO_ROOT, 'data', 'ruleset'), path.join(tmp, 'data', 'ruleset'));
        for (const dir of ['metadata', 'vault', 'data/plans']) {
            fs.symlinkSync(path.join(REPO_ROOT, dir), path.join(tmp, dir));
        }
        fs.symlinkSync(path.join(REPO_ROOT, 'config'), path.join(tmp, 'config'));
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
    assert.equal(res.summary.resolverTargets, 12);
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

test('violation: broken entityResolverTargets, dead MJCollaboration SpaceIDs, missing Org Shared grants, and unseeded rule category fail gate', () => {
    const tmp = makeTempRepoCopy();
    try {
        const manifestPath = path.join(tmp, 'data', 'inbox', 'manifest.json');
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

        manifest.accounts.find((a) => a.driverClass === 'MJCollaboration').syncPolicy.SpaceIDs = [
            '2AB41022-8DBD-58FA-9809-BC68941CE332',
        ];
        delete manifest.accounts.find((a) => a.accountScope === 'Org Shared').syncPolicy.AuthorizedUserIDs;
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
        assert.ok(res.errors.some((e) => /AuthorizedUserIDs/.test(e)));
        assert.ok(res.errors.some((e) => /Unseeded Phantom Category/.test(e)));
        assert.ok(res.errors.some((e) => /MJ_BizApps_Orders: Orders/.test(e)));
        assert.ok(res.errors.some((e) => /MJ_BizApps_Common: Courses/.test(e)));
        assert.ok(res.errors.some((e) => /DisplayField='DisplayName'/.test(e)));
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('T0 entity resolution: removing World Cheese Cup 2026 target or canonical record fails gate, and unresolvable names are rejected', () => {
    // Direct check on resolveRequiredT0Entities with an unresolvable name
    const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'inbox', 'manifest.json'), 'utf8'));
    const canonical = loadCanonicalRecordsByEntity(REPO_ROOT);
    const phantomRes = resolveRequiredT0Entities(
        [{ text: 'Phantom Cheese Summit 2099', canonicalMatch: 'Phantom Cheese Summit 2099', requireUnique: true }],
        manifest.entityResolverTargets,
        canonical,
    );
    assert.equal(phantomRes.resolved.length, 0);
    assert.equal(phantomRes.errors.length, 1);
    assert.match(phantomRes.errors[0], /Phantom Cheese Summit 2099/);

    // Removing MJ_BizApps_Tasks: Meetings from manifest entityResolverTargets makes World Cheese Cup 2026 unresolvable
    const tmp = makeTempRepoCopy();
    try {
        const manifestPath = path.join(tmp, 'data', 'inbox', 'manifest.json');
        const mf = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        mf.entityResolverTargets = mf.entityResolverTargets.filter((t) => t.EntityName !== 'MJ_BizApps_Tasks: Meetings');
        fs.writeFileSync(manifestPath, JSON.stringify(mf, null, 2), 'utf8');

        const res = validateInboxDemoDataset(tmp);
        assert.equal(res.ok, false);
        assert.ok(
            res.errors.some((e) => e.includes('World Cheese Cup 2026') && /cannot resolve/i.test(e)),
            `Expected unresolvable World Cheese Cup 2026 error, got: ${res.errors.join('\n')}`,
        );
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }

    // Keeping MJ_BizApps_Tasks: Meetings target but deleting the World Cheese Cup 2026 record also fails gate
    const tmpNoRec = makeTempRepoCopy();
    try {
        for (const [dirName, fileName] of [
            ['meetings', '.meetings.json'],
            ['meetings-open', '.meetings-open.json'],
        ]) {
            const targetDir = path.join(tmpNoRec, 'generated', dirName);
            fs.unlinkSync(targetDir);
            fs.cpSync(path.join(REPO_ROOT, 'generated', dirName), targetDir, { recursive: true });
            const filePath = path.join(targetDir, fileName);
            const rows = JSON.parse(fs.readFileSync(filePath, 'utf8')).filter(
                (r) => r.fields?.Name !== 'World Cheese Cup 2026',
            );
            fs.writeFileSync(filePath, JSON.stringify(rows, null, 2), 'utf8');
        }
        const res = validateInboxDemoDataset(tmpNoRec);
        assert.equal(res.ok, false);
        assert.ok(
            res.errors.some((e) => e.includes('World Cheese Cup 2026') && /cannot resolve/i.test(e)),
            `Expected missing canonical World Cheese Cup 2026 error, got: ${res.errors.join('\n')}`,
        );
    } finally {
        fs.rmSync(tmpNoRec, { recursive: true, force: true });
    }
});

test('committed .chunks/*.json and .append.ndjson are validated for schema, ID uniqueness, canonical refs, and secrets', () => {
    const tmp = makeTempRepoCopy();
    const inboxDir = path.join(tmp, 'data', 'inbox');
    try {
        // Valid cycle chunk + valid ad-hoc chunk + valid ndjson tick must ALL pass validation
        const cycleRes = runLoomInboxTicks({
            fixtureDir: inboxDir,
            cycle: '2026-12',
            ticks: 1,
            format: 'chunk',
            repoRoot: REPO_ROOT,
        });
        assert.equal(cycleRes.every((r) => r.written), true);

        const ndRes = runLoomInboxTicks({
            fixtureDir: inboxDir,
            mailboxes: ['demo.user@morecheese.org'],
            ticks: 1,
            format: 'ndjson',
            repoRoot: REPO_ROOT,
        });
        assert.equal(ndRes[0].written, true);

        const clean = validateInboxDemoDataset(tmp);
        assert.equal(clean.ok, true, `Expected valid chunks/ndjson to pass, got:\n${clean.errors.join('\n')}`);
        assert.equal(clean.summary.appendedBundles.demo, 2);
        assert.equal(clean.summary.appendedBundles.members, 1);

        // Violation 1: chunk collides with base Message.ID, cites unknown ORDER-99999, invalid Slack ChannelID, and leaks secret
        const badChunkPath = path.join(inboxDir, 'demo.user@morecheese.org.chunks', 'loom-cycle-2026-12.json');
        const baseDemo = JSON.parse(fs.readFileSync(path.join(inboxDir, 'demo.user@morecheese.org.json'), 'utf8'));
        const badChunk = JSON.parse(fs.readFileSync(badChunkPath, 'utf8'));
        badChunk.Messages[0].ID = baseDemo.Messages[0].ID;
        badChunk.Messages[0].Body += '\nUnknown ORDER-99999 leaked ghp_1234567890abcdefghij123456';
        badChunk.SlackMessages[0].ChannelID = 'ch-nonexistent';
        fs.writeFileSync(badChunkPath, JSON.stringify(badChunk, null, 2), 'utf8');

        // Violation 2: corrupt JSON line in .append.ndjson
        const ndPath = path.join(inboxDir, 'demo.user@morecheese.org.append.ndjson');
        fs.appendFileSync(ndPath, '{not valid json\n', 'utf8');

        const dirty = validateInboxDemoDataset(tmp);
        assert.equal(dirty.ok, false);
        assert.ok(dirty.errors.some((e) => e.includes('duplicate or missing Message.ID') && e.includes('loom-cycle-2026-12.json')));
        assert.ok(dirty.errors.some((e) => e.includes('ORDER-99999')));
        assert.ok(dirty.errors.some((e) => e.includes("unknown ChannelID 'ch-nonexistent'")));
        assert.ok(dirty.errors.some((e) => /Potential real secret/.test(e) && e.includes('loom-cycle-2026-12.json')));
        assert.ok(dirty.errors.some((e) => /Invalid JSON/.test(e) && e.includes('demo.user@morecheese.org.append.ndjson')));
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('semantic plan rejects swapped records, bad provenance, span drift and lost visual categories', () => {
    const tmp = makeTempRepoCopy();
    try {
        const file = path.join(tmp, 'data/inbox/semantic-mentions.plan.json');
        const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
        plan.targets.sale.recordId = plan.targets.draft.recordId;
        plan.targets.dropbox.contentSourceId = plan.targets.dropbox.accountId;
        plan.targets.policy.recordId = plan.targets.artifact.recordId;
        plan.targets.artifact.path = plan.targets.dropbox.path;
        plan.scenarios.A.anchors[0].start++;
        plan.scenarios.B.anchors.pop();
        plan.scenarios.C.afterDismissal.target = 'sale';
        plan.scenarios.D.anchors[1].visualCategory = 'DocumentOrPolicy';
        fs.writeFileSync(file, JSON.stringify(plan));
        const cli = spawnSync(process.execPath, [SCRIPT, tmp], { encoding: 'utf8' });
        assert.equal(cli.status, 1);
        for (const failure of ['semantic record: sale', 'Dropbox deck', 'MJ artifact', 'Canon policy',
            'Scenario A', 'Scenario B', 'Scenario C', 'Scenario D']) {
            assert.ok(cli.stderr.includes(failure), cli.stderr);
        }
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('semantic messages reject unreviewed copy, hidden recipients, HTML drift and inaccessible or late commitments', () => {
    const tmp = makeTempRepoCopy();
    try {
        const file = path.join(tmp, 'data/inbox/demo.user@morecheese.org.json');
        const data = JSON.parse(fs.readFileSync(file, 'utf8'));
        data.Messages.find((m) => m.ID === 'mc-semantic-invoice').BCCRecipients.push('outside@invalid.example');
        data.Messages.find((m) => m.ID === 'mc-semantic-pavilion').HTMLBody = '<p>Truncated</p>';
        data.TeamsChats.find((c) => c.ID === 'teams-1on1-rahimi').Participants.shift();
        data.TeamsMessages.find((m) => m.ID === 'tms-semantic-agreement').CreatedAt = data.SeededAt;
        data.TeamsMessages.find((m) => m.ID === 'tms-semantic-comparison').Body += ' Extra copy';
        fs.writeFileSync(file, JSON.stringify(data));
        const result = validateInboxDemoDataset(tmp);
        assert.equal(result.ok, false);
        for (const pattern of [/mc-semantic-invoice/, /pavilion: HTML/, /private ICF Teams/, /earlier authorized/, /tms-semantic-comparison/]) {
            assert.match(result.errors.join('\n'), pattern);
        }
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('semantic plan requires installed metadata and leaves Canon approval stamps to the server', () => {
    const tmp = makeTempRepoCopy();
    try {
        const metadata = path.join(tmp, 'metadata');
        fs.unlinkSync(metadata);
        fs.mkdirSync(metadata);
        fs.cpSync(path.join(REPO_ROOT, 'metadata/graph-concepts'), path.join(metadata, 'graph-concepts'), { recursive: true });
        fs.copyFileSync(path.join(REPO_ROOT, 'metadata/.mj-sync.json'), path.join(metadata, '.mj-sync.json'));
        const policyFile = path.join(metadata, 'graph-concepts/.sponsor-receiving.json');
        const policy = JSON.parse(fs.readFileSync(policyFile, 'utf8'));
        policy[0].fields.ApprovalMode = 'Person';
        fs.writeFileSync(policyFile, JSON.stringify(policy));
        const result = validateInboxDemoDataset(tmp);
        assert.equal(result.ok, false);
        assert.match(result.errors.join('\n'), /Invalid governed Canon policy/);
        assert.match(result.errors.join('\n'), /Invalid MJ artifact provenance/);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

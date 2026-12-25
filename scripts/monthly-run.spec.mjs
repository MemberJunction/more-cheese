/**
 * Specs for monthly-run.mjs — the dates that decide what the monthly routine does. Each case builds a
 * throwaway repo root, so none depends on the 90 MB tree; the CLI is exercised through spawnSync too.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mondayOf, monthEnd, due, status, lastBlogMonday, lastInternalMonday, dataEnds, nextCycle, communityAsOf, inboxAsOf, loomRef } from './monthly-run.mjs';
import { runLoomInboxTicks } from './loom-append-inbox.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'monthly-run.mjs');
const LOOM = '54df8fdc09cfd82ed706d8f1ec46576928ad77da';

function repo({ blog = [], internal = [], orders = [], asOf = '2026-10-31', community = null, hasCommunityRules = false, inboxManifest = null, inboxChunks = [] } = {}) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'monthly-run-'));
    const put = (rel, body) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), body); };
    for (const d of blog) put(`content/blog/${d.slice(0, 4)}/${d}-a-post.md`, '---\ntitle: x\n---\n');
    for (const [file, week] of internal) put(`vault/internal/${file}`, file.endsWith('.csv') ? `# title: x\n# week_of: ${week}\n` : `---\nweek_of: ${week}\n---\n`);
    put('generated/orders/.orders.part-01.json', JSON.stringify(orders.map(([d, s]) => ({ fields: { OrderDate: `${d}T00:00:00`, Status: s } }))));
    put('generated/checkpoint.json', JSON.stringify({ continuity: { asOfDate: asOf } }));
    if (community !== null) put('data/community/community.plan.json', JSON.stringify(community));
    if (hasCommunityRules) put('data/ruleset/community-rules.json', JSON.stringify({ version: 1 }));
    if (inboxManifest !== null) put('data/inbox/manifest.json', JSON.stringify(inboxManifest));
    for (const [rel, body] of inboxChunks) put(`data/inbox/${rel}`, JSON.stringify(body));
    put('.github/workflows/changes.yml', `      - uses: actions/checkout@v4\n        with:\n          repository: MemberJunction/loom\n          ref: ${LOOM}\n          path: loom\n`);
    return root;
}

test('dates: Monday of a week and the last day of a month', () => {
    assert.equal(mondayOf('2026-10-23'), '2026-10-19');
    assert.equal(mondayOf('2026-10-19'), '2026-10-19');
    assert.equal(mondayOf('2026-10-25'), '2026-10-19');
    assert.equal(monthEnd('2026-02'), '2026-02-28');
    assert.equal(monthEnd('2028-02'), '2028-02-29');
});

test('reads the newest blog week, internal week (front matter or CSV header), data end and next cycle', () => {
    const root = repo({
        blog: ['2026-10-19', '2026-10-23', '2026-10-21'],
        internal: [['memos/2026/2026-10-05-a.md', '2026-10-05'], ['spreadsheets/2026/2026-10-18-b.csv', '2026-10-12']],
        orders: [['2026-10-30', 'Confirmed'], ['2026-11-02', 'Draft']],
    });
    assert.equal(lastBlogMonday(root), '2026-10-19');
    assert.equal(lastInternalMonday(root), '2026-10-12');
    assert.equal(dataEnds(root), '2026-10-30', 'drafts do not move the data end');
    assert.equal(nextCycle(root), '2026-11');
    assert.equal(loomRef(root), LOOM);
});

test('nothing to read yet: an empty repo owes no blog or internal weeks', () => {
    const root = repo();
    assert.equal(lastBlogMonday(root), null);
    assert.equal(lastInternalMonday(root), null);
    assert.equal(dataEnds(root), null);
    const s = status(root, '2026-12-01');
    assert.deepEqual(s.blog.weeks, []);
    assert.deepEqual(s.internal.weeks, []);
});

test('a blog week is due only after its Sunday; a cycle only after its month ends', () => {
    const base = { lastBlog: '2026-10-19', lastInternal: '2026-10-12', dataEnd: '2026-10-31', cycle: '2026-11' };
    const early = due({ ...base, today: '2026-10-28' });
    assert.deepEqual(early.blog.weeks, [], 'the week of Oct 26 runs to Nov 1');
    assert.deepEqual(early.plan.cycles, []);
    assert.match(early.plan.note, /no cycle is due before 2026-12-01/);
    const lastDay = due({ ...base, today: '2026-11-30' });
    assert.deepEqual(lastDay.plan.cycles, [], 'not on the last day of the month itself');
    const dec1 = due({ ...base, today: '2026-12-01' });
    assert.deepEqual(dec1.blog.weeks, ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23']);
    assert.equal(dec1.blog.through, '2026-11-29');
    assert.deepEqual(dec1.plan.cycles, ['2026-11']);
});

test('a missed month is owed too, oldest first', () => {
    const s = due({ today: '2027-01-02', lastBlog: '2026-10-19', lastInternal: '2026-10-12', dataEnd: '2026-10-31', cycle: '2026-11' });
    assert.deepEqual(s.plan.cycles, ['2026-11', '2026-12']);
});

test('internal weeks stop at the data end, whatever today is', () => {
    const s = due({ today: '2026-12-01', lastBlog: '2026-10-19', lastInternal: '2026-09-28', dataEnd: '2026-10-31', cycle: '2026-11' });
    assert.deepEqual(s.internal.weeks, ['2026-10-05', '2026-10-12', '2026-10-19'], 'the week of Oct 26 ends Nov 1, after the data');
    assert.throws(() => due({ ...s, today: '12/01/2026', lastBlog: null, lastInternal: null, dataEnd: null, cycle: '2026-11' }), /YYYY-MM-DD/);
});

test('CLI: status as JSON and text, loom-ref, and a usage error', () => {
    const root = repo({ blog: ['2026-10-23'], internal: [['memos/2026/x.md', '2026-10-19']], orders: [['2026-10-31', 'Confirmed']] });
    const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8' });
    const json = run('status', '--today', '2026-12-01', '--json');
    assert.equal(json.status, 0, json.stderr);
    assert.deepEqual(JSON.parse(json.stdout).plan.cycles, ['2026-11']);
    const text = run('status', '--today', '2026-10-28');
    assert.equal(text.status, 0);
    assert.match(text.stdout, /2\. plan\s+next cycle 2026-11; due: none/);
    assert.equal(run('loom-ref').stdout.trim(), LOOM);
    assert.equal(run('bogus').status, 2);
});

test('communityAsOf and community extension status track data/community/community.plan.json', () => {
    const empty = repo({ hasCommunityRules: true });
    assert.equal(communityAsOf(empty), null);
    const sEmpty = status(empty, '2026-12-01');
    assert.equal(sEmpty.community.needsExtend, false);
    assert.match(sEmpty.community.note, /npm run community:plan/);

    const root = repo({ asOf: '2026-11-30', community: { asOf: '2026-10-31' }, hasCommunityRules: true });
    assert.equal(communityAsOf(root), '2026-10-31');
    const beforeMonthEnd = status(root, '2026-11-30');
    assert.equal(beforeMonthEnd.community.needsExtend, false);
    assert.deepEqual(beforeMonthEnd.community.cycles, []);

    const dec1 = status(root, '2026-12-01');
    assert.equal(dec1.community.next, '2026-11');
    assert.equal(dec1.community.needsExtend, true);
    assert.deepEqual(dec1.community.cycles, ['2026-11']);
});

test('inboxAsOf and inbox status track data/inbox/manifest.json and appended chunks', () => {
    const empty = repo();
    assert.equal(inboxAsOf(empty), null);
    assert.equal(status(empty, '2027-01-02').inbox.needsAppend, false);

    const root = repo({
        inboxManifest: { asOfDate: '2026-12-25' },
    });
    assert.equal(inboxAsOf(root), '2026-12-25');
    assert.equal(status(root, '2026-12-31').inbox.needsAppend, false);
    const jan1 = status(root, '2027-01-01');
    assert.equal(jan1.inbox.needsAppend, true);
    assert.deepEqual(jan1.inbox.cycles, ['2026-12']);

    const withChunk = repo({
        inboxManifest: { asOfDate: '2026-12-25' },
        inboxChunks: [['demo.user@morecheese.org.chunks/loom-cycle-2026-12.json', { TickNumber: 1, Cycle: '2026-12', GeneratedAt: '2026-12-31T09:00:00.000Z' }]],
    });
    assert.equal(inboxAsOf(withChunk), '2026-12-31');
    assert.equal(status(withChunk, '2027-01-01').inbox.needsAppend, false);
});

test('default inbox ticks do not block --cycle 2026-12 and running --cycle clears monthly-run status', () => {
    const root = repo({
        inboxManifest: { asOfDate: '2026-12-25' },
    });
    const inboxDir = path.join(root, 'data', 'inbox');
    try {
        // Two default ad-hoc appends advance inboxAsOf only to 2026-12-26 -> cycle 2026-12 is still due
        const defRuns = runLoomInboxTicks({ fixtureDir: inboxDir, ticks: 2, format: 'chunk' });
        assert.equal(defRuns.every((r) => r.written), true);
        assert.equal(inboxAsOf(root), '2026-12-26');
        const beforeCycle = status(root, '2027-01-01');
        assert.equal(beforeCycle.inbox.needsAppend, true);
        assert.deepEqual(beforeCycle.inbox.cycles, ['2026-12']);

        // Running --cycle 2026-12 writes loom-cycle-2026-12.json (not skipped!) and clears status
        const cycleRun = runLoomInboxTicks({ fixtureDir: inboxDir, cycle: '2026-12', ticks: 1, format: 'chunk' });
        assert.equal(cycleRun.every((r) => r.written), true);
        assert.equal(inboxAsOf(root), '2026-12-31');
        const afterCycle = status(root, '2027-01-01');
        assert.equal(afterCycle.inbox.needsAppend, false);
        assert.deepEqual(afterCycle.inbox.cycles, []);
        assert.equal(afterCycle.inbox.next, '2027-01');

        // Replaying --cycle 2026-12 is idempotent
        const cycleReplay = runLoomInboxTicks({ fixtureDir: inboxDir, cycle: '2026-12', ticks: 1, format: 'chunk' });
        assert.equal(cycleReplay.every((r) => !r.written && r.skippedDuplicate), true);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

/**
 * Specs for loom-append-inbox.mjs — tests auto-advancing consecutive default runs,
 * explicit tick & cycle idempotency, canonical person-to-organization accuracy,
 * Saint-Clair order/renewal isolation, base fixture immutability, and CLI flags.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
    generateInboxTickBundle,
    resolveCycleTickSpec,
    resolveNextInboxTick,
    runLoomInboxTicks,
} from './loom-append-inbox.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'loom-append-inbox.mjs');
const REPO_ROOT = path.resolve(path.dirname(SCRIPT), '..');

test('consecutive default runs auto-advance ticks (1, 2, 3) while explicit replay stays idempotent', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loom-append-auto-'));
    try {
        const baseFile = path.join(tmp, 'demo.user@morecheese.org.json');
        const baseContent = JSON.stringify({
            Mailbox: 'demo.user@morecheese.org',
            SeededAt: '2026-12-25T00:00:00.000Z',
            Messages: [],
            Events: [],
        });
        fs.writeFileSync(baseFile, baseContent, 'utf8');

        // Three consecutive default CLI runs (no --start-tick) must append ticks 1, 2, 3
        const run1 = spawnSync(
            process.execPath,
            [SCRIPT, '--dir', tmp, '--mailbox', 'demo.user@morecheese.org', '--json'],
            { encoding: 'utf8' },
        );
        assert.equal(run1.status, 0, run1.stderr);
        const r1 = JSON.parse(run1.stdout)[0];
        assert.equal(r1.tickNumber, 1);
        assert.equal(r1.written, true);

        const run2 = spawnSync(
            process.execPath,
            [SCRIPT, '--dir', tmp, '--mailbox', 'demo.user@morecheese.org', '--json'],
            { encoding: 'utf8' },
        );
        assert.equal(run2.status, 0, run2.stderr);
        const r2 = JSON.parse(run2.stdout)[0];
        assert.equal(r2.tickNumber, 2);
        assert.equal(r2.written, true);
        assert.notEqual(r1.bundle.Messages[0].ID, r2.bundle.Messages[0].ID);

        const run3 = spawnSync(
            process.execPath,
            [SCRIPT, '--dir', tmp, '--mailbox', 'demo.user@morecheese.org', '--json'],
            { encoding: 'utf8' },
        );
        assert.equal(run3.status, 0, run3.stderr);
        const r3 = JSON.parse(run3.stdout)[0];
        assert.equal(r3.tickNumber, 3);
        assert.equal(r3.written, true);
        assert.equal(resolveNextInboxTick(tmp, 'demo.user@morecheese.org'), 4);

        // Explicit replay of tick 2 must be idempotently skipped
        const replay = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['demo.user@morecheese.org'],
            startTick: 2,
            ticks: 1,
            format: 'chunk',
        });
        assert.equal(replay[0].written, false);
        assert.equal(replay[0].skippedDuplicate, true);
        assert.equal(fs.readFileSync(baseFile, 'utf8'), baseContent, 'base fixture must never be modified');
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('cycle mode uses its own loom-cycle-YYYY-MM.json identity, does not collide with default ticks, and replays idempotently', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loom-append-cycle-'));
    try {
        // First run two default auto-advance appends (writes loom-tick-0001.json and loom-tick-0002.json)
        const def1 = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['demo.user@morecheese.org'],
            ticks: 1,
            format: 'chunk',
        })[0];
        const def2 = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['demo.user@morecheese.org'],
            ticks: 1,
            format: 'chunk',
        })[0];
        assert.equal(def1.tickNumber, 1);
        assert.equal(def1.written, true);
        assert.equal(def2.tickNumber, 2);
        assert.equal(def2.written, true);

        // Now run --cycle 2026-12 and --cycle 2027-01: MUST NOT be shadowed or skipped!
        const dec = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['demo.user@morecheese.org'],
            cycle: '2026-12',
            ticks: 1,
            format: 'chunk',
        })[0];
        assert.equal(dec.cycle, '2026-12');
        assert.equal(dec.written, true);
        assert.equal(dec.skippedDuplicate, false);
        assert.match(dec.filePath, /loom-cycle-2026-12\.json$/);
        assert.equal(dec.bundle.Cycle, '2026-12');
        assert.match(dec.bundle.GeneratedAt, /^2026-12-31T/);
        assert.equal(dec.bundle.Messages[0].ID, 'loom-exec-msg-cycle-2026-12');
        assert.notEqual(dec.bundle.Messages[0].ID, def1.bundle.Messages[0].ID);

        const jan = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['demo.user@morecheese.org'],
            cycle: '2027-01',
            ticks: 1,
            format: 'chunk',
        })[0];
        assert.equal(jan.cycle, '2027-01');
        assert.equal(jan.written, true);
        assert.equal(jan.skippedDuplicate, false);
        assert.match(jan.filePath, /loom-cycle-2027-01\.json$/);
        assert.match(jan.bundle.GeneratedAt, /^2027-01-31T/);
        assert.equal(jan.bundle.Messages[0].ID, 'loom-exec-msg-cycle-2027-01');

        // Replaying --cycle 2026-12 and --cycle 2027-01 stays strictly idempotent
        const decRepeat = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['demo.user@morecheese.org'],
            cycle: '2026-12',
            ticks: 1,
            format: 'chunk',
        })[0];
        assert.equal(decRepeat.written, false);
        assert.equal(decRepeat.skippedDuplicate, true);

        // Next default auto-advance tick is still 3 (cycle chunks never steal ad-hoc tick numbers)
        assert.equal(resolveNextInboxTick(tmp, 'demo.user@morecheese.org'), 3);
        const def3 = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['demo.user@morecheese.org'],
            ticks: 1,
            format: 'chunk',
        })[0];
        assert.equal(def3.tickNumber, 3);
        assert.equal(def3.written, true);

        // Same non-collision guarantee in ndjson mode
        const ndDef = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['members@morecheese.org'],
            ticks: 1,
            format: 'ndjson',
        })[0];
        const ndCycle = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['members@morecheese.org'],
            cycle: '2026-12',
            ticks: 1,
            format: 'ndjson',
        })[0];
        const ndCycleRepeat = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['members@morecheese.org'],
            cycle: '2026-12',
            ticks: 1,
            format: 'ndjson',
        })[0];
        assert.equal(ndDef.written, true);
        assert.equal(ndCycle.written, true);
        assert.equal(ndCycleRepeat.written, false);
        assert.equal(ndCycleRepeat.skippedDuplicate, true);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('cycles prior to baseline 2026-12 and ambiguous --cycle + --start-tick are rejected', () => {
    assert.throws(() => resolveCycleTickSpec('2026-11'), /predates baseline cycle '2026-12'/);
    assert.throws(() => resolveCycleTickSpec('2025-06'), /predates baseline cycle '2026-12'/);
    assert.throws(
        () =>
            runLoomInboxTicks({
                fixtureDir: os.tmpdir(),
                mailboxes: ['demo.user@morecheese.org'],
                cycle: '2026-12',
                startTick: 1,
                dryRun: true,
            }),
        /Cannot combine cycle/,
    );
});

test('ndjson mode auto-advances across default runs and CLI handles --dry-run and invalid args', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loom-append-ndjson-'));
    try {
        const res1 = spawnSync(
            process.execPath,
            [SCRIPT, '--dir', tmp, '--mailbox', 'members@morecheese.org', '--ticks', '2', '--format', 'ndjson'],
            { encoding: 'utf8' },
        );
        assert.equal(res1.status, 0, res1.stderr);
        const res2 = spawnSync(
            process.execPath,
            [SCRIPT, '--dir', tmp, '--mailbox', 'members@morecheese.org', '--ticks', '1', '--format', 'ndjson'],
            { encoding: 'utf8' },
        );
        assert.equal(res2.status, 0, res2.stderr);

        const ndjsonPath = path.join(tmp, 'members@morecheese.org.append.ndjson');
        const lines = fs.readFileSync(ndjsonPath, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
        assert.deepEqual(
            lines.map((l) => l.TickNumber),
            [1, 2, 3],
        );

        const dry = spawnSync(
            process.execPath,
            [SCRIPT, '--dir', tmp, '--mailbox', 'demo.user@morecheese.org', '--ticks', '1', '--dry-run'],
            { encoding: 'utf8' },
        );
        assert.equal(dry.status, 0, dry.stderr);
        assert.match(dry.stdout, /DRY-RUN/);
        assert.equal(fs.existsSync(path.join(tmp, 'demo.user@morecheese.org.chunks')), false);

        const bad = spawnSync(process.execPath, [SCRIPT, '--bogus'], { encoding: 'utf8' });
        assert.equal(bad.status, 2);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('every hero tick matches canonical relationships and isolates ORDER-44821 / R-904 to Henri Dubois', () => {
    const people = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'generated', 'people', '.people.json'), 'utf8'));
    const orgs = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'generated', 'organizations', '.organizations.json'), 'utf8'));
    const rels = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'generated', 'relationships', '.relationships.json'), 'utf8'));
    const orgById = new Map(orgs.map((o) => [o.primaryKey.ID.toUpperCase(), o.fields.Name]));

    for (let tick = 1; tick <= 6; tick++) {
        const bundle = generateInboxTickBundle({ mailbox: 'demo.user@morecheese.org', tickNumber: tick });
        const msg = bundle.Messages[0];
        const allText = [
            msg.Subject,
            msg.Body,
            bundle.Events[0].Subject,
            bundle.Events[0].Body,
            bundle.SlackMessages[0].Body,
            bundle.TeamsMessages[0].Body,
        ].join('\n');

        // Verify canonical org matches generated/relationships
        const person = people.find((p) => String(p.fields.Email).toLowerCase() === msg.From.toLowerCase());
        assert.ok(person, `Tick ${tick}: sender ${msg.From} must exist in generated/people`);
        const pid = person.primaryKey.ID.toUpperCase();
        const activeOrgs = rels
            .filter(
                (r) =>
                    String(r.fields.FromPersonID ?? '').toUpperCase() === pid &&
                    r.fields.ToOrganizationID &&
                    String(r.fields.Status ?? '').toLowerCase() !== 'ended' &&
                    !r.fields.EndDate,
            )
            .map((r) => orgById.get(String(r.fields.ToOrganizationID).toUpperCase()))
            .filter(Boolean);

        // Must never contain stale wrong employers
        for (const wrongOrg of ['Plumgate Farm', 'Orchardmere Cheese & Provisions', 'Speltmoor Farmstead']) {
            assert.equal(allText.includes(wrongOrg), false, `Tick ${tick} (${msg.FromName}) must not cite wrong org ${wrongOrg}`);
        }

        if (activeOrgs.length === 0) {
            // Danielle Okafor: independent, no active employer
            assert.match(msg.Subject, /\(Independent\)/, `Tick ${tick} (${msg.FromName}) should be marked Independent`);
            assert.match(msg.Body, /formerly Mistlebrook Dairy/);
        } else {
            assert.ok(
                activeOrgs.some((org) => msg.Body.includes(org)),
                `Tick ${tick} (${msg.FromName}) must reference canonical active org(s): ${activeOrgs.join(', ')}`,
            );
        }

        // ORDER-44821 and R-904 belong EXCLUSIVELY to Henri Dubois (Fromagerie Saint-Clair)
        const isHenri = msg.From === 'henri.dubois.000107@lakemail.example';
        assert.equal(allText.includes('ORDER-44821'), isHenri, `Tick ${tick} (${msg.FromName}): ORDER-44821 isolation violated`);
        assert.equal(allText.includes('R-904'), isHenri, `Tick ${tick} (${msg.FromName}): R-904 isolation violated`);
    }
});

test('generateInboxTickBundle rejects invalid tickNumber', () => {
    assert.throws(() => generateInboxTickBundle({ tickNumber: 0 }), /positive integer/);
});

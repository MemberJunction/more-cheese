/**
 * Specs for loom-append-inbox.mjs — tests deterministic chunk and ndjson ticking,
 * idempotency on repeat ticks, base fixture immutability, and CLI invocation.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runLoomInboxTicks, generateInboxTickBundle } from './loom-append-inbox.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'loom-append-inbox.mjs');

test('chunk mode appends unique multi-source ticks and is idempotent on repeat run', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loom-append-chunk-'));
    try {
        const baseFile = path.join(tmp, 'demo.user@morecheese.org.json');
        const baseContent = JSON.stringify({ Mailbox: 'demo.user@morecheese.org', SeededAt: '2026-12-25T00:00:00.000Z', Messages: [], Events: [] });
        fs.writeFileSync(baseFile, baseContent, 'utf8');

        const first = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['demo.user@morecheese.org'],
            startTick: 1,
            ticks: 2,
            format: 'chunk',
        });
        assert.equal(first.length, 2);
        assert.equal(first[0].written, true);
        assert.equal(first[1].written, true);
        assert.equal(first[0].counts.Email, 1);
        assert.equal(first[0].counts.Calendar, 1);
        assert.equal(first[0].counts.Slack, 1);
        assert.equal(first[0].counts.Teams, 1);
        assert.notEqual(first[0].bundle.Messages[0].ID, first[1].bundle.Messages[0].ID);

        // Repeat tick 1 & 2 must be skipped cleanly without modifying base fixture
        const repeat = runLoomInboxTicks({
            fixtureDir: tmp,
            mailboxes: ['demo.user@morecheese.org'],
            startTick: 1,
            ticks: 2,
            format: 'chunk',
        });
        assert.equal(repeat[0].written, false);
        assert.equal(repeat[0].skippedDuplicate, true);
        assert.equal(repeat[1].written, false);
        assert.equal(repeat[1].skippedDuplicate, true);
        assert.equal(fs.readFileSync(baseFile, 'utf8'), baseContent, 'base fixture must never be modified');
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('ndjson mode appends unique lines and CLI supports --dry-run and invalid arg error', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loom-append-ndjson-'));
    try {
        const res = spawnSync(
            process.execPath,
            [SCRIPT, '--dir', tmp, '--mailbox', 'members@morecheese.org', '--ticks', '2', '--format', 'ndjson'],
            { encoding: 'utf8' },
        );
        assert.equal(res.status, 0, res.stderr);
        const ndjsonPath = path.join(tmp, 'members@morecheese.org.append.ndjson');
        const lines = fs.readFileSync(ndjsonPath, 'utf8').trim().split('\n');
        assert.equal(lines.length, 2);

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

test('generateInboxTickBundle rejects invalid tickNumber', () => {
    assert.throws(() => generateInboxTickBundle({ tickNumber: 0 }), /positive integer/);
});

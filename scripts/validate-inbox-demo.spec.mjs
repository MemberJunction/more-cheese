/**
 * Specs for validate-inbox-demo.mjs — verifies throwaway repo fixtures (clean, violation,
 * missing directory) plus CLI exit status.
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

function makeTempRepoCopy() {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-inbox-demo-'));
    fs.cpSync(path.join(REPO_ROOT, 'data', 'inbox'), path.join(tmp, 'data', 'inbox'), { recursive: true });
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

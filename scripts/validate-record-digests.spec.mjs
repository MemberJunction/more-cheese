import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateMoreCheeseRecordDigests } from './validate-record-digests.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');

test('validateMoreCheeseRecordDigests passes on repository demo bundle and CLI exits 0', () => {
  const res = validateMoreCheeseRecordDigests(REPO_ROOT);
  assert.equal(res.valid, true, res.errors.join('\n'));
  assert.equal(res.summary.digestTypes, 3);
  assert.equal(res.summary.sourceContributors, 16);
  assert.equal(res.summary.contributingApps, 6);
  assert.equal(res.summary.demos, 4);

  const cli = spawnSync(process.execPath, [path.join(HERE, 'validate-record-digests.mjs')], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /PASSED/);
});

test('validateMoreCheeseRecordDigests fails on missing bundle directory', () => {
  const emptyRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-rd-missing-'));
  try {
    const res = validateMoreCheeseRecordDigests(emptyRoot);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('Missing')));
  } finally {
    fs.rmSync(emptyRoot, { recursive: true, force: true });
  }
});

test('validateMoreCheeseRecordDigests catches tampered SHA-256 fingerprint, canonical drift, and future timestamp', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-rd-gate-'));
  try {
    const src = path.join(REPO_ROOT, 'data', 'record-digests', 'icf-record-digests-demo.json');
    const dstDir = path.join(tmp, 'data', 'record-digests');
    fs.mkdirSync(dstDir, { recursive: true });
    const parsed = JSON.parse(fs.readFileSync(src, 'utf8'));
    parsed.digestTypes[2].name = 'Wrong Name';
    parsed.demos[0].evidence[0].contentFingerprint = '0'.repeat(64);
    parsed.demos[0].evidence[1].sourceDateISO = '2026-12-31T00:00:00.000Z';
    fs.writeFileSync(path.join(dstDir, 'icf-record-digests-demo.json'), JSON.stringify(parsed, null, 2));
    const res = validateMoreCheeseRecordDigests(tmp);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('fingerprint mismatch')));
    assert.ok(res.errors.some((e) => e.includes("field 'name' mismatch")));
    assert.ok(res.errors.some((e) => e.includes('exceeds bundle asOfAtISO')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

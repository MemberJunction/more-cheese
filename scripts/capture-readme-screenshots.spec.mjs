import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  SHOT_SPECS,
  parseCliArgs,
  selectShots,
  buildExplorerUrl,
  readPngDimensions,
  sanitizeDomText,
  validateShotOutputs,
} from './capture-readme-screenshots.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(HERE, 'capture-readme-screenshots.mjs');

/** Build a minimal synthetic valid PNG buffer with specified IHDR dimensions and payload size. */
function makeFakePng(width, height, extraBytes = 0) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrLen = Buffer.alloc(4);
  ihdrLen.writeUInt32BE(13, 0);
  const ihdrType = Buffer.from('IHDR', 'ascii');
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 6;
  const crc = Buffer.alloc(4);
  const pad = Buffer.alloc(extraBytes);
  return Buffer.concat([sig, ihdrLen, ihdrType, ihdrData, crc, pad]);
}

test('SHOT_SPECS declares >= 20 unique shots with unique filenames', () => {
  assert.ok(SHOT_SPECS.length >= 20, `expected >= 20 shots, got ${SHOT_SPECS.length}`);
  const ids = new Set(SHOT_SPECS.map((s) => s.id));
  const files = new Set(SHOT_SPECS.map((s) => s.filename));
  assert.equal(ids.size, SHOT_SPECS.length);
  assert.equal(files.size, SHOT_SPECS.length);
});

test('parseCliArgs and selectShots filter cleanly', () => {
  const opts = parseCliArgs(['--base-url', 'http://localhost:4208/', '--only', 'committees,voting', '--max-kb', '350']);
  assert.equal(opts.baseUrl, 'http://localhost:4208');
  assert.equal(opts.maxKb, 350);
  const selected = selectShots(SHOT_SPECS, opts.only);
  assert.ok(selected.length >= 3);
  assert.ok(selected.every((s) => /committee|voting/i.test(`${s.id} ${s.domain}`)));
  assert.equal(buildExplorerUrl('http://localhost:4208/', '/app/Voting'), 'http://localhost:4208/app/Voting');
});

test('sanitizeDomText catches non-ICF emails and broken strings while passing clean ICF text', () => {
  assert.deepEqual(sanitizeDomText('International Cheese Federation — Marguerite Ashdown (m.ashdown@morecheese.example)'), []);
  const bad = sanitizeDomText('Signed in as staff@external-corp.invalid — Total: undefined');
  assert.ok(bad.length >= 2);
});

test('validateShotOutputs passes on clean synthetic PNGs and rejects missing, invalid, or oversized PNGs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mc-shots-'));
  try {
    const subset = SHOT_SPECS.slice(0, 2);

    // Missing case
    const missing = validateShotOutputs(dir, subset, 400);
    assert.equal(missing.ok, false);
    assert.equal(missing.failures.length, 2);

    // Clean case
    for (const s of subset) {
      writeFileSync(join(dir, s.filename), makeFakePng(2880, 1800, 1024));
    }
    const clean = validateShotOutputs(dir, subset, 400);
    assert.equal(clean.ok, true, clean.failures.join('; '));
    assert.equal(clean.results[0].width, 2880);
    assert.equal(clean.results[0].height, 1800);

    // Oversized case
    writeFileSync(join(dir, subset[0].filename), makeFakePng(2880, 1800, 450 * 1024));
    const over = validateShotOutputs(dir, subset, 400);
    assert.equal(over.ok, false);
    assert.ok(over.failures.some((f) => f.includes('oversized PNG')));

    // Corrupt PNG case
    writeFileSync(join(dir, subset[0].filename), Buffer.from('not-a-png-file-at-all-1234567890'));
    const corrupt = validateShotOutputs(dir, subset, 400);
    assert.equal(corrupt.ok, false);
    assert.ok(corrupt.failures.some((f) => f.includes('invalid PNG')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI --list, --dry-run, and --verify-only exit codes behave correctly', () => {
  const listRes = spawnSync(process.execPath, [SCRIPT, '--list'], { encoding: 'utf8' });
  assert.equal(listRes.status, 0);
  assert.ok(listRes.stdout.includes('01-federation-home-app-switcher.png'));

  const dryRes = spawnSync(process.execPath, [SCRIPT, '--dry-run', '--only', 'voting'], { encoding: 'utf8' });
  assert.equal(dryRes.status, 0);
  assert.ok(dryRes.stdout.includes('http://localhost:4208/app/Voting'));

  const emptyDir = mkdtempSync(join(tmpdir(), 'mc-shots-empty-'));
  try {
    const failRes = spawnSync(process.execPath, [SCRIPT, '--verify-only', '--out-dir', emptyDir], { encoding: 'utf8' });
    assert.equal(failRes.status, 1);
    assert.ok(failRes.stderr.includes('missing screenshot'));
  } finally {
    rmSync(emptyDir, { recursive: true, force: true });
  }
});

test('readPngDimensions rejects truncated buffers', () => {
  const res = readPngDimensions(Buffer.from([0x89, 0x50]));
  assert.equal(res.valid, false);
});

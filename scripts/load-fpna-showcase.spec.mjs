#!/usr/bin/env node
/**
 * Offline contract between More Cheese and the two sibling FP&A seeds. Run the
 * real CLI against throwaway workspaces so no test needs MJ, SQL or a sidecar.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  boardPackArtifacts, buildFpnaSeedPlan, computeMonthlyReserveSweep,
  ICF_FPNA_SHOWCASE_SPEC as spec,
  parseCliArgs, resolveRepoPaths, validateReservesDistributionPolicy,
  validateShowcasePrerequisites,
} from './load-fpna-showcase.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = join(root, 'scripts/load-fpna-showcase.mjs');
const read = (file) => readFileSync(join(root, file), 'utf8');
const brandKit = 'D862EB80-5635-5870-A342-C85C173EF39B';
const spaces = ['Finance, Audit & Endowment Committee', 'ICF Executive Board of Directors', 'ICF Staff'];
const owners = ['claire.dubois@morecheese.org', 'marco.bellini@morecheese.org'];
const editors = [
  ...owners, 'demo.user@morecheese.org',
  'm.ashdown@morecheese.example', 'd.oyelaran@morecheese.example', 'i.halloway@morecheese.example',
  'n.rahimi@morecheese.example', 'r.castellanos@morecheese.example', 'w.tsai@morecheese.example',
];
const sidecar = 'http://localhost:8000/ps';
const doc = '10000000-0000-4000-8000-000000000001';
const version = '20000000-0000-4000-8000-000000000001';
const slides = '30000000-0000-4000-8000-00000000000A';
const summary = { Artifacts: [
  { Format: 'doc', ArtifactID: doc, VersionID: version },
  { Format: 'slides', ArtifactID: slides.toLowerCase() },
] };

test('CLI defaults are offline-testable and explicit flags override workspace hints', () => {
  assert.deepEqual(parseCliArgs([], {}), {
    mj: null, fpna: null, presenters: [], sidecarUrl: null, skipMl: false, dryRun: false,
  });
  const env = { MJ_DIR: '/workspace/MJ', FPNA_DIR: '/workspace/bizapps-fpna' };
  assert.equal(parseCliArgs([], env).mj, env.MJ_DIR);
  assert.equal(parseCliArgs([], env).fpna, env.FPNA_DIR);
  assert.deepEqual(parseCliArgs([
    '--mj', '../MJ', '--fpna', '/another workspace/fpna', '--sidecar-url', sidecar,
    '--presenter', 'YOU@example.org', '--presenter', 'team@example.org', '--skip-ml', '--dry-run',
  ], env), {
    mj: '../MJ', fpna: '/another workspace/fpna', presenters: ['you@example.org', 'team@example.org'],
    sidecarUrl: sidecar, skipMl: true, dryRun: true,
  });
});

test('CLI rejects missing flag values, malformed email and invalid sidecar URLs', () => {
  for (const flag of ['--mj', '--fpna', '--presenter', '--sidecar-url']) {
    assert.throws(() => parseCliArgs([flag]), /requires a value/);
    assert.throws(() => parseCliArgs([flag, '--skip-ml']), /requires a value/);
  }
  assert.throws(() => parseCliArgs(['--presenter', 'bad']), /email/);
  assert.throws(() => parseCliArgs(['--sidecar-url', 'file:///tmp']), /HTTP/);
  assert.throws(() => parseCliArgs(['--skip']), /Unknown argument/);
});

test('FP&A is an Open App dependency immediately after Sales and the loader runs in test:gates', () => {
  const { dependencies } = JSON.parse(read('mj-app.json'));
  const apps = Object.keys(dependencies);
  assert.equal(apps[apps.indexOf('mj-bizapps-sales') + 1], 'mj-bizapps-fpna');
  assert.deepEqual(dependencies['mj-bizapps-fpna'], {
    version: '>=7.3.0 <8.0.0', repository: 'https://github.com/MemberJunction/bizapps-fpna',
  });
  const { scripts } = JSON.parse(read('package.json'));
  assert.equal(scripts['fpna:load'], 'node scripts/load-fpna-showcase.mjs');
  assert.ok(scripts['test:gates'].split(' ').includes('scripts/load-fpna-showcase.spec.mjs'));
});

test('demo build installs FP&A after dependencies and resumes its logged loader after elections', () => {
  const script = read('scripts/build-demo-db.sh');
  const apps = script.match(/^APPS=\(([^)]+)\)/m)[1].trim().split(/\s+/);
  const i = apps.indexOf('fpna:__mj_BizAppsFPNA');
  assert.equal(apps[i - 1], 'sales:__mj_BizAppsSales');
  for (const dep of ['common', 'tasks', 'accounting', 'orders', 'contracts']) {
    assert.ok(apps.slice(0, i).some((app) => app.startsWith(dep + ':')), dep);
  }
  assert.ok(script.includes('STEPS=(create mj apps more-cheese codegen data presenter spaces inbox elections fpna)'));
  const block = script.match(/^if due fpna; then([\s\S]*?)^fi/m)[1];
  assert.ok(block.includes('node scripts/load-fpna-showcase.mjs --mj "$WS/MJ" --fpna "$WS/bizapps-fpna"'));
  assert.match(block, /load-fpna-showcase\.log" 2>&1\s+s=\$\?.*ok \$s "load-fpna-showcase" fpna/);
});

test('builder defers only implicit offline runs and prints a runnable command with the original flags', (t) => {
  if (spawnSync('zsh', ['--version']).error?.code === 'ENOENT') {
    return t.skip('zsh is unavailable for the build-demo-db.sh CLI test');
  }
  const dir = mkdtempSync(join(tmpdir(), 'demo builder '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'MJ'));
  mkdirSync(join(dir, 'scripts'));
  writeFileSync(join(dir, 'mj-app.json'), '{}');
  const stub = (name, source) => writeFileSync(join(dir, name), source, { mode: 0o755 });
  stub('scripts/build-demo-db.sh', read('scripts/build-demo-db.sh'));
  stub('curl', '#!/bin/sh\necho "$@" >> probes\nexit "$HEALTH"\n');
  stub('node', `#!/bin/sh
    if [ "$1" = scripts/load-fpna-showcase.mjs ]; then
      printf '%s\\n' "$@" > loader-args
      exit "$LOADER"
    fi
  `);
  const env = { PATH: dir + ':/bin:/usr/bin', DB_HOST: 'mock', GRAPHQL_PORT: '4123', HEALTH: '1', LOADER: '0' };
  const run = (...args) => spawnSync('zsh', ['-f', ...args], { cwd: dir, env, encoding: 'utf8' });
  const common = ['scripts/build-demo-db.sh', '--ws', dir, '--db', 'Demo DB', '--logs', join(dir, 'logs')];
  const flags = ['--presenter', "o'neil@example.org", '--sidecar-url', sidecar + '?a=1&b=2', '--skip-ml'];
  const earlier = [...common, '--from', 'elections', ...flags];
  const deferred = run(...earlier);
  assert.equal(deferred.status, 0, deferred.stderr);
  assert.match(deferred.stdout, /FP&A deferred[\s\S]+DB_DATABASE=Demo DB/);
  assert.ok(!existsSync(join(dir, 'loader-args')));
  const resume = deferred.stdout.trim().split('\n').at(-1);
  assert.match(resume, /^scripts\/build-demo-db\.sh .*--from fpna/);
  const resumed = run('-c', resume);
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.deepEqual(readFileSync(join(dir, 'loader-args'), 'utf8').trim().split('\n'), [
    'scripts/load-fpna-showcase.mjs', '--mj', join(dir, 'MJ'), '--fpna', join(dir, 'bizapps-fpna'), ...flags,
  ]);
  env.LOADER = '7';
  assert.equal(run(...common, '--from', 'fpna').status, 1);
  assert.equal(run(...earlier, '--with-fpna').status, 1);
  assert.equal(readFileSync(join(dir, 'probes'), 'utf8'), '-sf --max-time 2 http://localhost:4123/healthcheck\n');
  env.HEALTH = '0';
  env.MJAPI_URL = 'http://localhost:4555/api/';
  assert.equal(run(...earlier).status, 1);
  assert.match(readFileSync(join(dir, 'probes'), 'utf8'), /4555\/api\/healthcheck\n$/);
});

test('treasury scope, live pack formats and ICF kit match the installed configuration', () => {
  assert.deepEqual(spec.entities, [
    { code: 'ICF-HQ', city: 'Madison', currency: 'USD' },
    { code: 'ICF-EU', city: 'Basel', currency: 'EUR' },
    { code: 'ICF-LAB', city: 'Burlington', currency: 'USD' },
  ]);
  assert.deepEqual(spec.assumptionSets, ['Production', 'Base', 'Outperform', 'Downside']);
  const kit = JSON.parse(read('config/brand-kits/.brand-kits.json')).find((r) => r.fields.Name === 'ICF Artisan Heritage Brand Kit');
  assert.equal(spec.brandKitName, kit.fields.Name);
  assert.equal(spec.brandKitId, kit.primaryKey.ID);
  assert.equal(spec.brandKitId, brandKit);
  assert.equal(new Set(spec.actions).size, 7);
  assert.equal(spec.boardPack.operation, 'FPNA.GenerateBoardPackArtifact');
  assert.deepEqual(spec.boardPack.formats, ['doc', 'slides']);
});

test('FY27 Model 4 candidates have positive investments, staffing and cash flows, with feasible constraints', () => {
  assert.deepEqual(spec.models['4'], { name: 'FY27 Capital Allocation', method: 'MILP', currency: 'USD' });
  const bets = spec.capitalBets;
  assert.deepEqual(bets.map((b) => b.Name), [
    'Madison Tasting Hall Expansion', 'Alpine Cheese Accreditation Portal', 'Basel Cold-Chain Logistics Hub',
    'AI Sensory Quality Lab', 'Artisan Exporter Trade Mission',
  ]);
  assert.equal(new Set(bets.map((b) => b.Id)).size, 5);
  const positive = (n) => Number.isFinite(n) && n > 0;
  for (const bet of bets) {
    assert.ok(bet.Id && positive(bet.UpfrontCost) && positive(bet.FteRequired));
    assert.ok(Number.isInteger(bet.StartWeekIndex) && bet.StartWeekIndex >= 0);
    assert.ok(bet.StartWeekIndex + bet.WeeklyCashFlows.length <= 13);
    for (const flows of [bet.WeeklyCashFlows, bet.AnnualPostHorizonCashFlows]) {
      assert.ok(flows.length && flows.every(positive), bet.Name);
    }
    assert.ok(bet.AnnualPostHorizonCashFlows.length <= 3);
    if (bet.DependsOnId) {
      const prerequisite = bets.find((b) => b.Id === bet.DependsOnId);
      assert.ok(prerequisite.StartWeekIndex < bet.StartWeekIndex);
      assert.ok(!bet.MutuallyExclusiveGroup || prerequisite.MutuallyExclusiveGroup !== bet.MutuallyExclusiveGroup);
    }
  }
  assert.ok(bets.some((b) => b.DependsOnId));
  assert.ok(bets.some((b) => b.MutuallyExclusiveGroup && bets.some((c) => c !== b && c.MutuallyExclusiveGroup === b.MutuallyExclusiveGroup)));
});

test('PS v2 trains three models live, references #172 once and ships no serialized weights', () => {
  const { models } = spec;
  assert.deepEqual(Object.keys(models).filter((id) => models[id].training === 'live'), ['1', '2a', '3A']);
  assert.deepEqual(models['1'].history, ['OrderHeader', 'PaymentHeader']);
  assert.match(models['1'].method, /LightGBM.*CQR/);
  assert.match(models['2a'].method, /calibrated binary/i);
  assert.match(models['3A'].method, /Holt-Winters ETS.*Fourier-Ridge-AR\(1\).*conformal/);
  assert.deepEqual(models['6'].targetCoverage, { 'ICF-HQ': 0.86, 'ICF-EU': 0.74 });
  assert.equal(models['6'].driftWarning, 'ICF-EU');
  assert.deepEqual(models['2b'], {
    name: 'Individual Member Renewal', source: 'more-cheese#172', training: 'external',
    pipelineId: '88F21AF6-E859-49A9-96BF-52E1F49D7C50',
    predictionUnitId: '2CD30970-BB54-4E0F-B275-84017F882EBE',
    recordProcessId: 'A93F4310-3A1A-409C-BA17-9522AF747A8F',
  });
  assert.equal(Object.values(models).filter((m) => /individual member renewal/i.test(m.name)).length, 1);
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0');
  const weights = /\.(pkl|pickle|joblib|onnx|h5|keras|pt|pth|ckpt|safetensors|lgbm|xgb|model|ubj|cbm|weights|bin)$|(?:lightgbm|xgboost|model[-_]?weights)\.(txt|json)$/i;
  assert.deepEqual(files.filter((f) => weights.test(f)), []);
});

test('the legacy and #172 renewal pipelines cannot both ship, and the rebuilt unit and process agree', () => {
  const dir = 'metadata/ml-training-pipelines';
  const signals = readdirSync(join(root, dir))
    .filter((file) => file.endsWith('.json') && file !== '.mj-sync.json')
    .flatMap((file) => JSON.parse(read(join(dir, file))))
    .filter((row) => row.fields.TargetEntityID === '@lookup:MJ: Entities.Name=MoreCheese: Member Renewal Signals');
  assert.equal(signals.length, 1, 'Keep one Member Renewal Signals pipeline through the #172 transition');
  const model = spec.models['2b'];
  // The base branch still has the legacy pipeline. Once the #172 bundle is
  // present, verify the actual foreign keys without requiring it for a preview.
  if (existsSync(join(root, dir, '.ps-model-rebuild.json'))) {
    assert.equal(signals[0].primaryKey.ID, model.pipelineId);
    assert.equal(signals[0].fields.PredictionUnitID, model.predictionUnitId);
    const units = JSON.parse(read('metadata/ml-prediction-units/.ps-model-rebuild.json'));
    assert.ok(units.some((unit) => unit.primaryKey.ID === model.predictionUnitId));
    const processes = JSON.parse(read('metadata/record-processes/.ps-model-rebuild.json'));
    const scoring = processes.find((r) => r.primaryKey.ID === model.recordProcessId);
    assert.equal(JSON.parse(scoring.fields.Configuration).autoTrain.pipelineId, model.pipelineId);
  }
});

function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'icf fpna '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const mj = join(dir, 'MJ');
  const paths = resolveRepoPaths({ mj }, join(dir, 'more-cheese'));
  const env = { TMPDIR: dir, MJ_DEV_AUTH_DEFAULT_EMAIL: 'owner@example.org', DB_DATABASE: 'ICF_Demo' };
  const api = join(dir, 'api.mjs');
  const driver = join(mj, 'node_modules/mssql/index.js');
  const run = (...args) => spawnSync(process.execPath, ['--import', pathToFileURL(api).href, cli, '--mj', mj, ...args], {
    cwd: dir, encoding: 'utf8', env,
  });
  const put = (file, source) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
  };
  put(paths.mjApiPackage, '{}');
  // No network or real driver. Keep the CLI, child processes and file boundaries real.
  put(api, `
    import { writeFileSync } from 'node:fs';
    globalThis.fetch = async (url, options) => {
      if (url.endsWith('/healthcheck')) {
        if (process.env.FAIL === 'offline') throw new Error('unreachable');
        return Response.json({ status: 'ok' });
      }
      if (url.endsWith('/auth/dev-login')) return Response.json({ token: 'test' });
      const { query, variables } = JSON.parse(options.body);
      writeFileSync('probe.json', JSON.stringify({ url, query, ...variables }));
      return Response.json({ data: { RunDynamicView: { Success: true, RowCount: process.env.FAIL === 'api-db' ? 0 : 1 } } });
    };
  `);
  put(driver, `
    const fs = require('node:fs');
    module.exports = {
      NVarChar: () => 'nvarchar',
      Decimal: () => 'decimal',
      Int: 'int',
      TinyInt: 'tinyint',
      DateTimeOffset: 'datetimeoffset',
      ConnectionPool: class {
        connect() { if (process.env.FAIL === 'connect') throw new Error('SQL unavailable'); }
        request() { this.params = {}; return this; }
        input(name, type, value) { this.params[name] = value; return this; }
        query(sql) {
          if (sql.includes('DB_NAME()')) {
            return { recordset: [{ DatabaseName: process.env.FAIL === 'sql-db' ? 'WrongDB' : process.env.DB_DATABASE }] };
          }
          if (this.params.presenters) {
            fs.writeFileSync('presenters.json', JSON.stringify({ sql, ...this.params }));
            return { recordset: JSON.parse(this.params.presenters).filter(email => email === 'missing@example.org').map(Email => ({ Email })) };
          }
          if (this.params.reservesPolicies) {
            fs.writeFileSync('reserves-policy.json', JSON.stringify({ sql, ...this.params }));
            const rows = JSON.parse(this.params.reservesPolicies);
            return { recordset: rows.map(r => ({ CompanyCode: r.code, MonthlyOpexBaseline: r.monthlyOpexBaseline, ReserveFloor: r.monthlyOpexBaseline * this.params.floorMonths })) };
          }
          if (this.params.spaces && !this.params.artifacts) {
            fs.writeFileSync('targets.json', JSON.stringify({ sql, ...this.params }));
            if (process.env.FAIL === 'spaces') throw new Error('No open FP&A target space');
            return {};
          }
          fs.writeFileSync('query.json', JSON.stringify({ sql, ...this.params }));
          return { recordset: [{ Priority: 2, Editors: 3 }] };
        }
        close() { fs.writeFileSync('closed', 'yes'); }
      },
    };
  `);
  put(paths.seedScript, `
    import { writeFileSync } from 'node:fs';
    writeFileSync('treasury.json', JSON.stringify({
      package: process.env.MJAPI_PACKAGE_JSON, user: process.env.MJ_DEV_AUTH_DEFAULT_EMAIL, api: process.env.MJAPI_URL,
    }));
  `);
  const output = (file) => JSON.parse(readFileSync(join(paths.fpna, file), 'utf8'));
  const recorded = (file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  return { paths, run, put, output, dir, driver, env, recorded };
}

test('resolveRepoPaths prefers --fpna, then the MJ workspace, then the More Cheese sibling', () => {
  const root = '/other/more-cheese';
  const opts = { mj: '/ws/MJ' };
  assert.equal(resolveRepoPaths({ ...opts, fpna: '/custom' }, root, () => true).fpna, '/custom');
  assert.equal(resolveRepoPaths(opts, root, () => true).fpna, '/ws/bizapps-fpna');
  assert.equal(resolveRepoPaths(opts, root, () => false).fpna, '/other/bizapps-fpna');
  assert.equal(resolveRepoPaths({}, root).mj, '/other/MJ');
});

test('plan is repeatable and preserves the exact order, arguments and grant targets for previews and live runs', () => {
  const args = ['--mj', '/ws/MJ', '--fpna', '/ws/fpna', '--sidecar-url', sidecar, '--presenter', 'You@example.org', '--presenter', editors[0]];
  const opts = parseCliArgs(args);
  const plan = buildFpnaSeedPlan(opts);
  const treasury = { id: 'treasury', script: '/ws/fpna/scripts/seed-more-cheese-fpna.mjs', args: [] };
  const reservesPolicy = {
    id: 'reserves-policy',
    name: 'ICF Nonprofit 2× OpEx Monthly Reserves Policy',
    cadence: 'monthly',
    floorType: 'MonthsOfOpex',
    floorMonths: 2,
    lookaheadDays: 30,
    companies: [
      { code: 'ICF-HQ', currency: 'USD', monthlyOpexBaseline: 215000, highWaterMarkFloor: 430000 },
      { code: 'ICF-EU', currency: 'EUR', monthlyOpexBaseline: 90000, highWaterMarkFloor: 180000 },
      { code: 'ICF-LAB', currency: 'USD', monthlyOpexBaseline: 46500, highWaterMarkFloor: 93000 },
    ],
  };
  assert.deepEqual(plan, { dryRun: false, steps: [
    treasury,
    reservesPolicy,
    { id: 'ml', script: '/ws/fpna/scripts/seed-more-cheese-fpna-ml.mjs',
      args: ['--brand-kit-id', brandKit, '--reuse-existing', '--sidecar-url', sidecar, '--json-out', '<temp>/board-pack.json'] },
    { id: 'link', spaces, folder: 'FP&A Board Packs', grantEmails: [...editors, 'you@example.org'],
      requiredEmails: [...owners, 'you@example.org'] },
  ] });
  assert.deepEqual(buildFpnaSeedPlan(opts), plan);
  assert.deepEqual(buildFpnaSeedPlan({ ...opts, dryRun: true }), { ...plan, dryRun: true });
  assert.deepEqual(buildFpnaSeedPlan({ ...opts, skipMl: true }), { dryRun: false, steps: [treasury, reservesPolicy] });
  assert.ok(!buildFpnaSeedPlan(parseCliArgs([], {})).steps[2].args.includes('--sidecar-url'));
});

test('ICF nonprofit 2x OpEx monthly reserves distribution policy validates cleanly and computes monthly sweep above high-water mark', () => {
  const policy = validateReservesDistributionPolicy(spec.reservesPolicy);
  assert.equal(policy.cadence, 'monthly');
  assert.equal(policy.floorType, 'MonthsOfOpex');
  assert.equal(policy.floorMonths, 2);
  assert.equal(policy.lookaheadDays, 30);

  // Surplus cash above the forecasted 2× monthly OpEx high-water mark sweeps into reserves.
  assert.deepEqual(computeMonthlyReserveSweep(policy, 'ICF-HQ', 685000), {
    companyCode: 'ICF-HQ', currency: 'USD', monthlyOpexBaseline: 215000,
    floorMonths: 2, highWaterMarkFloor: 430000, forecastedMinCash: 685000, sweepAmount: 255000,
  });
  assert.deepEqual(computeMonthlyReserveSweep(policy, 'ICF-EU', 340000), {
    companyCode: 'ICF-EU', currency: 'EUR', monthlyOpexBaseline: 90000,
    floorMonths: 2, highWaterMarkFloor: 180000, forecastedMinCash: 340000, sweepAmount: 160000,
  });
  assert.deepEqual(computeMonthlyReserveSweep(policy, 'ICF-LAB', 192500), {
    companyCode: 'ICF-LAB', currency: 'USD', monthlyOpexBaseline: 46500,
    floorMonths: 2, highWaterMarkFloor: 93000, forecastedMinCash: 192500, sweepAmount: 99500,
  });

  // Cash at or below the 2× OpEx high-water floor sweeps 0 (never dips into operating cushion).
  assert.equal(computeMonthlyReserveSweep(policy, 'ICF-HQ', 430000).sweepAmount, 0);
  assert.equal(computeMonthlyReserveSweep(policy, 'ICF-HQ', 310000).sweepAmount, 0);

  // Reject malformed policies deterministically.
  assert.throws(() => validateReservesDistributionPolicy({ ...policy, cadence: 'quarterly' }), /monthly/);
  assert.throws(() => validateReservesDistributionPolicy({ ...policy, floorType: 'FixedAmount' }), /MonthsOfOpex/);
  assert.throws(() => validateReservesDistributionPolicy({ ...policy, floorMonths: 0 }), /floorMonths/);
  assert.throws(() => validateReservesDistributionPolicy({ ...policy, lookaheadDays: 0 }), /lookaheadDays/);
  assert.throws(() => validateReservesDistributionPolicy({ ...policy, companies: policy.companies.slice(0, 2) }), /missing ICF entity ICF-LAB/);
  assert.throws(() => validateReservesDistributionPolicy({
    ...policy,
    companies: policy.companies.map((c) => (c.code === 'ICF-EU' ? { ...c, currency: 'USD' } : c)),
  }), /currency mismatch/);
  assert.throws(() => validateReservesDistributionPolicy({
    ...policy,
    companies: policy.companies.map((c) => (c.code === 'ICF-HQ' ? { ...c, monthlyOpexBaseline: -10 } : c)),
  }), /monthlyOpexBaseline/);
});

test('preflight reports missing MJ and seed files, and checks both seeds before writing anything', (t) => {
  const { paths, run } = workspace(t);
  assert.throws(() => validateShowcasePrerequisites(paths, {}, () => false),
    /MJAPI\/package.json[\s\S]+seed-more-cheese-fpna.mjs[\s\S]+seed-more-cheese-fpna-ml.mjs/);
  assert.throws(() => validateShowcasePrerequisites(paths, { skipMl: true }, (p) => p !== paths.seedScript), /seed-more-cheese-fpna.mjs/);
  assert.throws(() => validateShowcasePrerequisites(paths), /seed-more-cheese-fpna-ml.mjs/);
  assert.doesNotThrow(() => validateShowcasePrerequisites(paths, { skipMl: true }));
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /seed-more-cheese-fpna-ml.mjs[\s\S]*--skip-ml/);
  assert.ok(!existsSync(join(paths.fpna, 'treasury.json')));
});

test('dry run needs no external services or ML script and --skip-ml runs only the deterministic seed', (t) => {
  const { run, paths, output, dir, env } = workspace(t);
  env.FAIL = 'offline';
  const preview = run('--dry-run');
  assert.equal(preview.status, 0, preview.stderr);
  assert.deepEqual(JSON.parse(preview.stdout).steps.map((s) => s.id), ['treasury', 'reserves-policy', 'ml', 'link']);
  assert.ok(!existsSync(join(paths.fpna, 'treasury.json')));
  delete env.FAIL;
  const result = run('--skip-ml');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Applied ICF Nonprofit 2× OpEx Monthly Reserves Policy/);
  assert.match(result.stdout, /Treasury only/);
  assert.deepEqual(output('treasury.json'), { package: paths.mjApiPackage, user: editors[0], api: 'http://localhost:4000' });
  const reservesSql = JSON.parse(readFileSync(join(dir, 'reserves-policy.json'), 'utf8'));
  assert.equal(reservesSql.floorType, 'MonthsOfOpex');
  assert.equal(reservesSql.floorMonths, 2);
  assert.equal(reservesSql.lookaheadDays, 30);
  assert.equal(reservesSql.scopeType, 'Company');
  assert.deepEqual(JSON.parse(reservesSql.reservesPolicies), spec.reservesPolicy.companies);
  assert.match(reservesSql.sql, /UPDATE dp SET[\s\S]+FloorType = @floorType[\s\S]+FloorAmount = NULL[\s\S]+FloorMonths = @floorMonths/);
  assert.match(reservesSql.sql, /__mj_BizAppsFPNA\.DistributionPolicy/);
  assert.match(reservesSql.sql, /__mj_BizAppsAccounting\.CompanyProfile/);
  assert.ok(!existsSync(join(dir, 'targets.json')));
  assert.ok(existsSync(join(dir, 'closed')));
  assert.equal(run('--unknown').status, 1);
});

test('live preflight fails before either seed on driver, connection, database, MJAPI, presenter or space errors', (t) => {
  const { paths, run, put, dir, driver, env } = workspace(t);
  put(paths.mlScript, 'throw new Error("ML must not run");');
  for (const [failure, reason] of [
    ['offline', /MJAPI preflight.*unreachable/], ['connect', /SQL unavailable/],
    ['sql-db', /WrongDB.*DB_DATABASE=ICF_Demo/], ['api-db', /MJAPI database check.*DB_DATABASE=ICF_Demo/],
    ['spaces', /No open FP&A target space/], ['presenter', /Missing active --presenter: missing@example.org/],
  ]) {
    env.FAIL = failure;
    const result = failure === 'presenter' ? run('--presenter', 'missing@example.org') : run();
    assert.equal(result.status, 1, failure);
    assert.match(result.stderr, reason);
    assert.ok(!existsSync(join(paths.fpna, 'treasury.json')), failure);
    assert.ok(existsSync(join(dir, 'closed')), failure);
    rmSync(join(dir, 'closed'));
  }
  delete env.FAIL;
  delete env.DB_DATABASE;
  assert.match(run('--skip-ml').stderr, /Set DB_DATABASE/);
  env.DB_DATABASE = 'ICF_Demo';
  rmSync(driver);
  const missingDriver = run('--skip-ml');
  assert.equal(missingDriver.status, 1);
  assert.match(missingDriver.stderr, /mssql/);
  assert.ok(!existsSync(join(paths.fpna, 'treasury.json')));
});

test('preflight defers the three treasury personas and checks other active presenters using SQL parameters', (t) => {
  const { run, recorded, env, output } = workspace(t);
  env.GRAPHQL_PORT = '4123';
  const presenters = [...owners, 'astrid.lindqvist@morecheese.org', "O'Neil@example.org"];
  const result = run('--skip-ml', ...presenters.flatMap(email => ['--presenter', email]));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(output('treasury.json').api, 'http://localhost:4123');
  const check = recorded('presenters.json');
  assert.deepEqual(JSON.parse(check.presenters), ["o'neil@example.org"]);
  assert.match(check.sql, /__mj\.\[User\] WHERE IsActive = 1/);
  assert.doesNotMatch(check.sql, /neil@example/);
});

test('summary parsing accepts native and compact pairs and rejects malformed or ambiguous IDs', () => {
  const expected = [{ format: 'doc', artifactId: doc, versionId: version }, { format: 'slides', artifactId: slides, versionId: null }];
  assert.deepEqual(boardPackArtifacts({ boardPack: summary }), expected);
  assert.deepEqual(boardPackArtifacts({ docArtifactId: doc, docVersionId: version, slidesArtifactId: slides }), expected);
  assert.deepEqual(boardPackArtifacts({ artifacts: [...summary.Artifacts, ...summary.Artifacts] }), expected);
  assert.throws(() => boardPackArtifacts({ docArtifactId: 'bad' }), /ArtifactID/);
  assert.throws(() => boardPackArtifacts({ docArtifactId: doc, docVersionId: 'bad' }), /VersionID/);
  assert.throws(() => boardPackArtifacts({ artifacts: [{ artifactId: doc, format: 'sheet' }] }), /format/);
  assert.throws(() => boardPackArtifacts({ artifacts: [...summary.Artifacts, { format: 'doc', artifactId: doc }] }), /Conflicting/);
  assert.throws(() => boardPackArtifacts({ docArtifactId: doc, slidesArtifactId: doc }), /distinct/);
  assert.throws(() => boardPackArtifacts({ boardPackArtifactIds: [doc, slides] }), /doc and slides/);
  assert.throws(() => boardPackArtifacts({ boardPack: { ...summary, Success: false } }), /failed/);
  assert.throws(() => boardPackArtifacts({ Success: false, boardPack: summary }), /failed/);
});

test('full runs reject failed or incomplete packs and never link partial results', (t) => {
  const { run, paths, put, dir } = workspace(t);
  for (const incomplete of [{}, { Artifacts: [] }, { Success: false }, { Artifacts: [summary.Artifacts[0]] }, { slidesArtifactId: slides }]) {
    assert.throws(() => boardPackArtifacts(incomplete), /Board pack/);
    put(paths.mlScript, `console.log('FPNA_ML_SUMMARY=${JSON.stringify(incomplete)}');`);
    const result = run();
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /Board pack/);
    assert.ok(!existsSync(join(dir, 'query.json')));
  }
});

test('CLI stops at the first failing seed and rejects untagged or malformed summaries', (t) => {
  const { run, paths, put } = workspace(t);
  put(paths.mlScript, `console.log('${JSON.stringify(summary)}');`);
  const noIds = run();
  assert.equal(noIds.status, 1);
  assert.match(noIds.stderr, /no board pack summary/);
  put(paths.mlScript, 'console.log("FPNA_ML_SUMMARY={broken");');
  assert.equal(run().status, 1);
  put(paths.mlScript, 'console.log("Training"); process.exit(7);');
  const failed = run();
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /exit 7/);
  put(paths.seedScript, 'process.exit(2);');
  const stopped = run();
  assert.equal(stopped.status, 1);
  assert.match(stopped.stderr, /exit 2/);
  assert.doesNotMatch(stopped.stdout, /Training/);
});

// The driver records the SQL boundary only. Never open a real connection in test:gates.
for (const channel of ['--json-out', 'stdout marker']) {
  test(`live CLI passes the ICF contract, links IDs from ${channel} using the host driver and cleans up`, (t) => {
    const { paths, run, put, output, env, recorded } = workspace(t);
    env.MJAPI_URL = 'http://localhost:4444/api/';
    put(paths.mlScript, `
      import { readFileSync, writeFileSync } from 'node:fs';
      readFileSync('treasury.json');
      const args = process.argv.slice(2);
      const out = args[args.indexOf('--json-out') + 1];
      writeFileSync('ml.json', JSON.stringify({ args, spec: JSON.parse(process.env.ICF_FPNA_SHOWCASE_SPEC) }));
      const json = JSON.stringify(${JSON.stringify(summary)});
      if ('${channel}' === '--json-out') writeFileSync(out, json);
      else console.log('FPNA_ML_SUMMARY=' + json);
    `);
    const result = run('--fpna', paths.fpna, '--presenter', "O'Neil@example.org", '--sidecar-url', sidecar);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /Skip missing or closed space: Finance/);
    assert.match(result.stdout, /Linked 2 board pack artifacts/);
    const ml = output('ml.json');
    assert.deepEqual(ml.spec, spec);
    assert.deepEqual(ml.args.slice(0, -1), ['--brand-kit-id', brandKit, '--reuse-existing', '--sidecar-url', sidecar, '--json-out']);
    assert.ok(!existsSync(dirname(ml.args.at(-1))));
    assert.equal(output('treasury.json').api, 'http://localhost:4444/api');
    const probe = recorded('probe.json');
    assert.equal(probe.url, env.MJAPI_URL);
    assert.equal(probe.input.BypassCache, true);
    assert.equal(probe.input.ExtraFilter, "DB_NAME() = N'ICF_Demo'");
    const targets = recorded('targets.json');
    assert.deepEqual(JSON.parse(targets.spaces), spaces);
    assert.match(targets.sql, /ROW_NUMBER\(\) OVER \(PARTITION BY Name ORDER BY __mj_CreatedAt ASC, ID ASC\)/);
    assert.match(targets.sql, /WHERE ClosedAt IS NULL[\s\S]+s\.rn = 1/);
    const query = recorded('query.json');
    assert.ok(query.sql.includes(targets.sql));
    assert.deepEqual(JSON.parse(query.artifacts), boardPackArtifacts(summary));
    assert.deepEqual(JSON.parse(query.spaces), spaces);
    assert.equal(query.folder, 'FP&A Board Packs');
    assert.deepEqual(JSON.parse(query.emails), [...editors, "o'neil@example.org"]);
    assert.deepEqual(JSON.parse(query.requiredEmails), [...owners, "o'neil@example.org"]);
    assert.doesNotMatch(query.sql, /neil@example/);
    assert.match(query.sql, /WHEN 'doc' THEN 'Markdown Document' WHEN 'slides' THEN 'Presentation'/);
    assert.match(query.sql, /INSERT __mj_BizAppsCollaboration.SpaceItem/);
    assert.match(query.sql, /INSERT __mj_BizAppsCollaboration.SpaceAnchor/);
    assert.match(query.sql, /r.Name IN \('Finance', 'Senior Finance \(AR\)', 'CFO'\)/);
    assert.match(query.sql, /e.UserID, 1, 1, 0, 1 FROM @packs/);
    assert.match(query.sql, /SET CanRead = 1, CanEdit = 1, CanShare = 1/);
    assert.match(query.sql, /home.OwnerID[\s\S]+SpaceMember m[\s\S]+m.SpaceID = home.ID AND m.Status = 'Active'/);
    assert.match(query.sql, /u.IsActive = 1\s+WHERE NOT EXISTS \(SELECT 1 FROM @editors/);
    assert.match(query.sql, /r.UserID, 1, 0, 0, 0 FROM @readers[\s\S]+WHERE NOT EXISTS/);
    assert.match(query.sql, /SET CanRead = 1\s+FROM __mj.ArtifactPermission a JOIN @readers/);
    assert.ok(existsSync(join(dirname(paths.mj), 'closed')));
  });
}

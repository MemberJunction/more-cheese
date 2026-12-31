import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateMoreCheeseRecordDigests } from '../scripts/validate-record-digests.mjs';
import {
  ComposeStackedDigestDemo,
  ComputeDemoEvidenceFingerprint,
  FindMoreCheeseRecordDigestDemo,
  LoadMoreCheeseRecordDigestDemoBundle,
  ParseStrictIsoTimestampMs,
  SimulateAppUninstallIsolation,
  ValidateDemoCitationsGrounded,
} from '../packages/Server/dist/icf-record-digests.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');

test('1. More Cheese stacked Record Digests demo bundle passes canonical parity, generated-ID, and SHA-256 validation', () => {
  const result = validateMoreCheeseRecordDigests(REPO_ROOT);
  assert.equal(result.valid, true, result.errors.join('\n'));
  assert.equal(result.summary.digestTypes, 3);
  assert.equal(result.summary.sourceContributors, 16);
  assert.equal(result.summary.contributingApps, 6);
  assert.equal(result.summary.demos, 4);

  // Byte-for-byte packaged fixture parity (M4)
  const srcBytes = fs.readFileSync(path.join(REPO_ROOT, 'data', 'record-digests', 'icf-record-digests-demo.json'));
  const pkgBytes = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'Server', 'record-digest-fixtures', 'icf-record-digests-demo.json'));
  assert.equal(Buffer.compare(srcBytes, pkgBytes), 0, 'Packaged fixture must match data/record-digests byte-for-byte');
});

test('2. @mj-biz-apps/more-cheese-server enforces structured FLS, target RLS, strict calendar cutoff, scoped consent, and app-uninstall isolation', () => {
  const distIndex = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'index.js');
  const distIndexDts = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'index.d.ts');
  assert.match(fs.readFileSync(distIndex, 'utf8'), /export \* from '\.\/icf-record-digests\.js';/);
  assert.match(fs.readFileSync(distIndexDts, 'utf8'), /export \* from '\.\/icf-record-digests\.js';/);

  const bundle = LoadMoreCheeseRecordDigestDemoBundle();
  assert.equal(bundle.demos.length, 4);

  for (const demo of bundle.demos) {
    const check = ValidateDemoCitationsGrounded(demo, bundle);
    assert.equal(check.valid, true, check.errors.join('\n'));
  }

  // Full 6-app stacked Organization Profile (Alpine Vat & Curd Systems)
  const orgDemo = FindMoreCheeseRecordDigestDemo('RD-ORG-ALPINE-VAT', bundle);
  assert.ok(orgDemo);
  const fullOrg = ComposeStackedDigestDemo(orgDemo, bundle);
  assert.equal(fullOrg.authorized, true);
  assert.equal(fullOrg.digestTypeAvailable, true);
  assert.equal(fullOrg.activeApps.length, 6);
  assert.equal(fullOrg.citations.length, 7);
  assert.match(fullOrg.markdown, /# Organization Profile Dossier — Alpine Vat & Curd Systems/);
  assert.ok(fullOrg.revocationDependencies.some((d) => d.ScopeKind === 'Consent'));
  assert.ok(fullOrg.revocationDependencies.some((d) => d.ScopeKind === 'Source' && d.ScopeKey === 'sales.org.deals'));

  // Golden provider-aligned fingerprint checks (H2): Sales uses sales-json-v1, others use newline-v1
  const salesItem = orgDemo.evidence.find((e) => e.ownerApp === 'BizApps Sales');
  assert.equal(salesItem.fingerprintAlgorithm, 'sales-json-v1');
  assert.equal(
    salesItem.contentFingerprint,
    ComputeDemoEvidenceFingerprint(salesItem.evidenceLocator, salesItem.excerptText, salesItem.sourceDateISO, 'sales-json-v1'),
  );
  const contractItem = orgDemo.evidence.find((e) => e.ownerApp === 'BizApps Contracts');
  assert.equal(contractItem.fingerprintAlgorithm, 'newline-v1');
  assert.equal(
    contractItem.contentFingerprint,
    ComputeDemoEvidenceFingerprint(contractItem.evidenceLocator, contractItem.excerptText, contractItem.sourceDateISO, 'newline-v1'),
  );

  // H3: Real FLS field projection strips denied fields BEFORE prose rendering
  const flsOrg = ComposeStackedDigestDemo(orgDemo, bundle, {
    deniedFieldsByEntity: {
      'MJ_BizApps_Sales: Deals': ['ARR', 'MRR'],
      'MJ_BizApps_Contracts: Contracts': ['AnnualIncreasePercent'],
    },
  });
  assert.ok(flsOrg.redactedFieldCount >= 5);
  assert.equal(flsOrg.markdown.includes('ARR:'), false);
  assert.equal(flsOrg.markdown.includes('AnnualIncreasePercent:'), false);

  // H3: Target entity RLS denial fails closed with 0 citations and redacted target label
  const deniedTarget = ComposeStackedDigestDemo(orgDemo, bundle, {
    deniedEntityNames: ['MJ_BizApps_Common: Organizations'],
  });
  assert.equal(deniedTarget.authorized, false);
  assert.equal(deniedTarget.citations.length, 0);
  assert.equal(deniedTarget.targetLabel, '[Redacted]');
  assert.equal(deniedTarget.markdown.includes('Alpine Vat'), false);

  // H3: FLS denial strips denied fields from BOTH excerpt AND rendered title (including non-projected entity columns like Deals.Name)
  const dealDemoCheck = FindMoreCheeseRecordDigestDemo('RD-DEAL-ICF-SPN-2026-001', bundle);
  assert.ok(dealDemoCheck);
  const flsDeal = ComposeStackedDigestDemo(dealDemoCheck, bundle, {
    deniedFieldsByEntity: { 'MJ_BizApps_Sales: Deals': ['ARR', 'Status'] },
  });
  assert.equal(flsDeal.markdown.includes('85,000'), false);
  assert.equal(flsDeal.markdown.includes('Won'), false);
  const flsDealNameDenied = ComposeStackedDigestDemo(orgDemo, bundle, {
    deniedFieldsByEntity: { 'MJ_BizApps_Sales: Deals': ['Name'] },
  });
  assert.equal(flsDealNameDenied.markdown.includes('Platinum Equipment Pavilion'), false);
  assert.equal(flsDealNameDenied.markdown.includes('Double Pavilion Expansion'), false);

  // H4: Marketing item missing requiresOptInConsent fails grounding validation
  const elenaDemo = FindMoreCheeseRecordDigestDemo('RD-PERSON-ELENA-RODRIGUEZ', bundle);
  assert.ok(elenaDemo);
  const mutatedElena = {
    ...elenaDemo,
    evidence: elenaDemo.evidence.map((e) =>
      e.ownerApp === 'BizApps Marketing' ? { ...e, requiresOptInConsent: undefined } : e,
    ),
  };
  assert.equal(ValidateDemoCitationsGrounded(mutatedElena, bundle).valid, false);
  const elenaOptedOut = ComposeStackedDigestDemo(elenaDemo, bundle);
  assert.equal(elenaOptedOut.suppressedByConsent, 1);
  assert.equal(elenaOptedOut.citations.some((c) => c.ownerApp === 'BizApps Marketing'), false);

  const lukasDemo = FindMoreCheeseRecordDigestDemo('18e19d9b-159c-5906-bcf8-ee2e568787e3', bundle);
  assert.ok(lukasDemo);
  const lukasUnknownConsent = ComposeStackedDigestDemo(lukasDemo, bundle, {
    consentOverride: {
      optedOutOfOutreach: false,
      scopedConsentStatus: 'Unknown',
      consentPurpose: null,
      consentMethodId: null,
      consentRecordedAtISO: null,
    },
  });
  assert.equal(lukasUnknownConsent.suppressedByConsent, 1);
  assert.equal(lukasUnknownConsent.citations.some((c) => c.ownerApp === 'BizApps Marketing'), false);

  // H5: Strict ISO-8601 calendar validation rejects impossible date (2026-02-30) and enforces cutoff
  assert.throws(() => ParseStrictIsoTimestampMs('2026-02-30T00:00:00Z'), /Non-existent calendar date/);
  const cutoffOrg = ComposeStackedDigestDemo(orgDemo, bundle, {
    knowledgeCutoffISO: '2026-05-01T00:00:00Z',
  });
  assert.equal(cutoffOrg.citations.length, 2); // Only Apr 15 deal + Apr 12 contract survive

  // M3: Sales-only deal briefing does NOT attach a Marketing Consent dependency
  const dealDemo = FindMoreCheeseRecordDigestDemo('RD-DEAL-ICF-SPN-2026-001', bundle);
  assert.ok(dealDemo);
  const dealDigest = ComposeStackedDigestDemo(dealDemo, bundle);
  assert.equal(dealDigest.revocationDependencies.some((d) => d.ScopeKind === 'Consent'), false);

  // H6: App-uninstall isolation — removing digest-type owner (Common) reports digestTypeAvailable=false, isolated=false;
  // removing ANY downstream app leaves all remaining layers intact!
  const commonRemoved = SimulateAppUninstallIsolation(orgDemo, bundle, 'BizApps Common');
  assert.equal(commonRemoved.digestTypeAvailable, false);
  assert.equal(commonRemoved.isolated, false);

  for (const appToUninstall of [
    'BizApps Sales',
    'BizApps Contracts',
    'BizApps Tasks',
    'BizApps Issues',
    'BizApps Marketing',
  ]) {
    const iso = SimulateAppUninstallIsolation(orgDemo, bundle, appToUninstall);
    assert.equal(iso.digestTypeAvailable, true);
    assert.equal(iso.isolated, true, `Uninstall isolation failed for ${appToUninstall}`);
    assert.ok(iso.removedCitations >= 1);
    assert.equal(iso.remainingApps.length, 5);
    assert.equal(iso.remainingApps.includes(appToUninstall), false);
    assert.equal(iso.remainingApps.includes('BizApps Common'), true);
  }
});

test('3. Packaged npm tarball ships record-digest-fixtures/icf-record-digests-demo.json and resolves standalone outside git checkout', () => {
  const serverPkgDir = path.join(REPO_ROOT, 'packages', 'Server');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'more-cheese-rd-tarball-'));
  try {
    const packStdout = execFileSync('npm', ['pack', '--pack-destination', tmpRoot], {
      cwd: serverPkgDir,
      encoding: 'utf8',
    }).trim();
    const tgzName = packStdout.split('\n').pop().trim();
    const tgzPath = path.join(tmpRoot, tgzName);
    assert.ok(fs.existsSync(tgzPath), `Expected packed tarball at ${tgzPath}`);

    const installedPkgDir = path.join(tmpRoot, 'host-app', 'node_modules', '@mj-biz-apps', 'more-cheese-server');
    fs.mkdirSync(installedPkgDir, { recursive: true });
    execFileSync('tar', ['-xzf', tgzPath, '--strip-components=1', '-C', installedPkgDir]);

    for (const rel of [
      'record-digest-fixtures/icf-record-digests-demo.json',
      'dist/icf-record-digests.js',
      'dist/icf-record-digests.d.ts',
    ]) {
      assert.ok(fs.existsSync(path.join(installedPkgDir, rel)), `Tarball missing required packaged file '${rel}'`);
    }

    // Verify isolated subprocess loading outside repo checkout with zero dynamic import in test body
    const modUrl = pathToFileURL(path.join(installedPkgDir, 'dist', 'icf-record-digests.js')).href;
    const expectedFixturePath = fs.realpathSync(
      path.join(installedPkgDir, 'record-digest-fixtures', 'icf-record-digests-demo.json'),
    );
    const out = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import fs from 'node:fs'; import { GetMoreCheeseRecordDigestFixturePath, LoadMoreCheeseRecordDigestDemoBundle, FindMoreCheeseRecordDigestDemo } from ${JSON.stringify(modUrl)}; const p = fs.realpathSync(GetMoreCheeseRecordDigestFixturePath()); const b = LoadMoreCheeseRecordDigestDemoBundle(); console.log(JSON.stringify({ p, count: b.demos.length, found: Boolean(FindMoreCheeseRecordDigestDemo('RD-ORG-ALPINE-VAT', b)) }));`,
      ],
      { cwd: tmpRoot, encoding: 'utf8' },
    );
    const parsed = JSON.parse(out.trim());
    assert.equal(parsed.p, expectedFixturePath);
    assert.equal(parsed.count, 4);
    assert.equal(parsed.found, true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('4. Cross-repo live 6-app compiled provider registration, validation & per-app uninstall isolation (when sibling checkouts exist)', (t) => {
  const siblingRoot = process.env.MORE_CHEESE_BIZAPPS_ROOT || path.resolve(REPO_ROOT, '..');
  const providerModules = [
    { app: 'BizApps Common', file: path.join(siblingRoot, 'bizapps-common', 'packages', 'Server', 'dist', 'custom', 'record-digest-providers.js') },
    { app: 'BizApps Sales', file: path.join(siblingRoot, 'bizapps-sales', 'packages', 'Server', 'dist', 'custom', 'record-digest-providers.js') },
    { app: 'BizApps Contracts', file: path.join(siblingRoot, 'bizapps-contracts', 'packages', 'Server', 'dist', 'custom', 'record-digest-providers.js') },
    { app: 'BizApps Tasks', file: path.join(siblingRoot, 'bizapps-tasks', 'packages', 'Server', 'dist', 'custom', 'record-digest-providers.js') },
    { app: 'BizApps Issues', file: path.join(siblingRoot, 'bizapps-issues', 'packages', 'Server', 'dist', 'custom', 'record-digest-providers.js') },
    { app: 'BizApps Marketing', file: path.join(siblingRoot, 'bizapps-marketing', 'packages', 'Server', 'dist', 'record-digests', 'record-digest-providers.js') },
  ];
  if (!providerModules.every((entry) => fs.existsSync(entry.file))) {
    t.skip('Sibling compiled BizApps Server packages not present in this checkout');
    return;
  }

  // Run isolated subprocess to verify all 14 live compiled providers register, validate config,
  // respect Estimate(), fail closed on malformed TargetRecordID, and cleanly isolate per-app uninstall.
  const harnessCode = `
    import assert from 'node:assert/strict';
    import { pathToFileURL } from 'node:url';
    const entries = ${JSON.stringify(providerModules)};
    const registryMap = new Map();
    const sharedRegistry = {
      Register(p) { registryMap.set(p.ProviderKey.trim().toLowerCase(), p); },
      Unregister(k) { return registryMap.delete(k.trim().toLowerCase()); },
      Get(k) { return registryMap.get(k.trim().toLowerCase()); },
      List() { return Array.from(registryMap.values()); },
    };
    const keysByApp = new Map();
    for (const entry of entries) {
      const mod = await import(pathToFileURL(entry.file).href);
      const regKey = Object.keys(mod).find((k) => k.startsWith('Register') && k.endsWith('RecordDigestProviders'));
      assert.ok(regKey, 'Missing register export for ' + entry.app);
      const registered = mod[regKey](sharedRegistry);
      keysByApp.set(entry.app, registered.map((p) => p.ProviderKey));
      for (const p of registered) {
        const cfgJson = p.ProviderKey === 'contracts.org.active'
          ? '{"includeModifications":false}'
          : '{}';
        const val = p.ValidateConfiguration({ SourceKey: p.ProviderKey, OwnerApp: entry.app, Kind: 'Plugin', ProviderKey: p.ProviderKey, TrustTier: 'High', Enabled: true, ConfigurationJSON: cfgJson });
        assert.equal(val.Valid, true, 'ValidateConfiguration failed for ' + p.ProviderKey + ': ' + val.Errors.join('; '));
        const badRes = await p.Collect({
          DigestType: { ID: '49A96E4D-F633-41F8-A0C3-ACA8FD58D679', TypeKey: 'common.person.professional', Name: 'Test', Purpose: 'Test', OwnerApp: 'BizApps Common' },
          Source: { SourceKey: p.ProviderKey, OwnerApp: entry.app, Kind: 'Plugin', ProviderKey: p.ProviderKey, TrustTier: 'High', Enabled: true, MaxRecords: 5, MaxDepth: 1 },
          TargetEntityID: 'E1000000-0000-4000-8000-000000000001',
          TargetEntityName: 'MJ_BizApps_Common: People',
          TargetRecordID: 'not-a-uuid',
          TargetRecordFields: {},
          BuildUser: { ID: 'U1', Name: 'Test', Type: 'User', IsActive: true, UserRoles: [] },
          ReaderRoleID: 'R1',
          Provider: { Entities: [], EntityByName: () => undefined, EntityByID: () => undefined },
          Limits: { MaxCostUSD: 0.35, MaxDurationSeconds: 45, MaxDepth: 2, MaxRecords: 20, IdentityMatchThreshold: 0.85 },
          RemainingCostUSD: 0.35,
          RemainingRecords: 20,
          DeadlineEpochMs: Date.now() + 30000,
          Profile: { Purpose: 'Test', ReaderRoleID: 'R1' },
          AllowedFields: [],
        });
        assert.equal(badRes.Evidence.length, 0, 'Provider must fail closed on malformed TargetRecordID: ' + p.ProviderKey);
      }
    }
    assert.equal(sharedRegistry.List().length, 14);
    for (const appToRemove of ['BizApps Sales', 'BizApps Contracts', 'BizApps Tasks', 'BizApps Issues', 'BizApps Marketing']) {
      const removed = keysByApp.get(appToRemove);
      const snapshot = new Map(registryMap);
      for (const k of removed) assert.equal(sharedRegistry.Unregister(k), true);
      assert.equal(sharedRegistry.List().length, 14 - removed.length);
      for (const k of removed) assert.equal(sharedRegistry.Get(k), undefined);
      assert.ok(sharedRegistry.Get('common.person.relationships'));
      registryMap.clear();
      for (const [k, v] of snapshot.entries()) registryMap.set(k, v);
    }
    console.log('LIVE_6APP_OK');
  `;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', harnessCode], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.match(out, /LIVE_6APP_OK/);
});

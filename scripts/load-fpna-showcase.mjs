#!/usr/bin/env node
/**
 * FP&A snapshots, model calibration and board packs depend on the installed data and
 * running engines. Keep them out of release migrations. FP&A owns the two seeds,
 * More Cheese owns the ICF inputs and sharing the returned MJ artifacts.
 *
 *   npm run fpna:load -- --mj ../MJ [--fpna ../bizapps-fpna] [--presenter you@example.org]
 *                        [--sidecar-url http://localhost:8000] [--skip-ml] [--dry-run]
 * Dry runs are offline. Live runs verify MJAPI and the host SQL connection before either seed.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLAIRE = 'claire.dubois@morecheese.org';
const MARCO = 'marco.bellini@morecheese.org';
const TREASURY_PERSONAS = new Set([CLAIRE, MARCO, 'astrid.lindqvist@morecheese.org']);

export const ICF_FPNA_SHOWCASE_SPEC = Object.freeze({
  entities: [
    { code: 'ICF-HQ', city: 'Madison', currency: 'USD' },
    { code: 'ICF-EU', city: 'Basel', currency: 'EUR' },
    { code: 'ICF-LAB', city: 'Burlington', currency: 'USD' },
  ],
  assumptionSets: ['Production', 'Base', 'Outperform', 'Downside'],
  // ICF nonprofit monthly Reserves Distribution Policy: sweep cash above the
  // forecasted 30-day high-water mark of 2× monthly operating expenses into reserves.
  reservesPolicy: {
    name: 'ICF Nonprofit 2× OpEx Monthly Reserves Policy',
    cadence: 'monthly',
    floorType: 'MonthsOfOpex',
    floorMonths: 2,
    lookaheadDays: 30,
    scopeType: 'Company',
    distributionYearStartMonth: 1,
    distributionYearStartDay: 1,
    openingCashMaxAgeDays: 14,
    effectiveFrom: '2026-01-01T00:00:00Z',
    companies: [
      { code: 'ICF-HQ', currency: 'USD', monthlyOpexBaseline: 215000 },
      { code: 'ICF-EU', currency: 'EUR', monthlyOpexBaseline: 90000 },
      { code: 'ICF-LAB', currency: 'USD', monthlyOpexBaseline: 46500 },
    ],
    notes: 'Nonprofit 2× monthly OpEx reserves sweep: cash above the forecasted high-water mark of 2× monthly operating expenses sweeps monthly into ICF reserves.',
  },
  brandKitId: 'D862EB80-5635-5870-A342-C85C173EF39B',
  brandKitName: 'ICF Artisan Heritage Brand Kit',
  // FY27 Model 4 MILP candidates use FP&A's CapitalCandidateSpec. All amounts are
  // in HQ planning USD. Week zero starts the horizon, upfront cost is separate.
  capitalBets: [
    {
      Id: 'madison', Name: 'Madison Tasting Hall Expansion', UpfrontCost: 145000, FteRequired: 2,
      StartWeekIndex: 0, WeeklyCashFlows: [800, 1200, 1600, 2000, 2400, 2800, 3200],
      AnnualPostHorizonCashFlows: [52000, 76000, 85000], MutuallyExclusiveGroup: 'FY27-facilities',
    },
    {
      Id: 'alpine', Name: 'Alpine Cheese Accreditation Portal', UpfrontCost: 48000, FteRequired: 1,
      StartWeekIndex: 1, WeeklyCashFlows: [400, 700, 900, 1100, 1300, 1600],
      AnnualPostHorizonCashFlows: [20000, 29000, 34000],
    },
    {
      Id: 'basel', Name: 'Basel Cold-Chain Logistics Hub', UpfrontCost: 165000, FteRequired: 2.5,
      StartWeekIndex: 2, WeeklyCashFlows: [1200, 1600, 2100, 2500, 3100],
      AnnualPostHorizonCashFlows: [61000, 82000, 95000], MutuallyExclusiveGroup: 'FY27-facilities',
    },
    {
      Id: 'sensory', Name: 'AI Sensory Quality Lab', UpfrontCost: 82000, FteRequired: 1.5,
      StartWeekIndex: 3, WeeklyCashFlows: [600, 900, 1300, 1800, 2200],
      AnnualPostHorizonCashFlows: [27000, 46000, 57000], DependsOnId: 'alpine',
    },
    {
      Id: 'export', Name: 'Artisan Exporter Trade Mission', UpfrontCost: 32000, FteRequired: 0.5,
      StartWeekIndex: 5, WeeklyCashFlows: [500, 1100, 1900, 3200],
      AnnualPostHorizonCashFlows: [16000, 17000, 13000],
    },
  ],
  models: {
    '1': { name: 'Invoice Collections Timing', training: 'live', method: 'Quantile LightGBM + CQR',
      history: ['OrderHeader', 'PaymentHeader'] },
    '2a': { name: 'B2B Organization Renewal & Churn Hazard', training: 'live', method: 'Calibrated binary' },
    '2b': {
      name: 'Individual Member Renewal', source: 'more-cheese#172', training: 'external',
      pipelineId: '88F21AF6-E859-49A9-96BF-52E1F49D7C50',
      predictionUnitId: '2CD30970-BB54-4E0F-B275-84017F882EBE',
      recordProcessId: 'A93F4310-3A1A-409C-BA17-9522AF747A8F',
    },
    '3A': { name: 'Weekly Operating Cash Series', training: 'live',
      method: 'Damped Holt-Winters ETS + Fourier-Ridge-AR(1) + conformal intervals' },
    '4': { name: 'FY27 Capital Allocation', method: 'MILP', currency: 'USD' },
    '6': { name: 'Historical Calibration', interval: 'P10–P90',
      targetCoverage: { 'ICF-HQ': 0.86, 'ICF-EU': 0.74 }, driftWarning: 'ICF-EU', cause: 'Under-dispersed intervals' },
  },
  actions: [
    'Run Cash Monte Carlo', 'Optimize Capital Allocation', 'Run Reverse Stress Test',
    'Explain Cash Variance', 'Score Account Churn Risk', 'Get Forecast Calibration', 'Generate Board Pack Artifact',
  ],
  boardPack: {
    operation: 'FPNA.GenerateBoardPackArtifact', formats: ['doc', 'slides'],
    spaces: ['Finance, Audit & Endowment Committee', 'ICF Executive Board of Directors', 'ICF Staff'],
    folder: 'FP&A Board Packs',
    grantEmails: [
      CLAIRE, MARCO, 'demo.user@morecheese.org',
      'm.ashdown@morecheese.example', 'd.oyelaran@morecheese.example', 'i.halloway@morecheese.example',
      'n.rahimi@morecheese.example', 'r.castellanos@morecheese.example', 'w.tsai@morecheese.example',
    ],
  },
});

export function parseCliArgs(argv, env = process.env) {
  const opts = { mj: env.MJ_DIR ?? null, fpna: env.FPNA_DIR ?? null, presenters: [], sidecarUrl: null, skipMl: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--dry-run') opts.dryRun = true;
    else if (flag === '--skip-ml') opts.skipMl = true;
    else {
      if (!['--mj', '--fpna', '--presenter', '--sidecar-url'].includes(flag)) throw new Error(`Unknown argument ${flag}`);
      const value = argv[++i]?.trim();
      if (!value || value.startsWith('--')) throw new Error(`${flag} requires a value`);
      if (flag === '--presenter') {
        if (!/^[^\s@]+@[^\s@]+$/.test(value)) throw new Error('--presenter requires an email address');
        opts.presenters.push(value.toLowerCase());
      } else if (flag === '--sidecar-url') {
        if (!URL.canParse(value) || !/^https?:\/\//i.test(value)) throw new Error('--sidecar-url requires an HTTP(S) URL');
        opts.sidecarUrl = value;
      } else opts[flag.slice(2)] = value;
    }
  }
  return opts;
}

const isFile = (file) => statSync(file, { throwIfNoEntry: false })?.isFile();

export function resolveRepoPaths(opts, root = ROOT, exists = existsSync) {
  const mj = resolve(opts.mj ?? join(root, '../MJ'));
  const sibling = resolve(mj, '../bizapps-fpna');
  const fpna = resolve(opts.fpna ?? (exists(sibling) ? sibling : join(root, '../bizapps-fpna')));
  return {
    mj, fpna, mjApiPackage: join(mj, 'packages/MJAPI/package.json'),
    seedScript: join(fpna, 'scripts/seed-more-cheese-fpna.mjs'),
    mlScript: join(fpna, 'scripts/seed-more-cheese-fpna-ml.mjs'),
  };
}

export function validateShowcasePrerequisites(paths, { skipMl = false } = {}, hasFile = isFile) {
  const required = [paths.mjApiPackage, paths.seedScript];
  if (!skipMl) required.push(paths.mlScript);
  const missing = required.filter((file) => !hasFile(file));
  if (missing.length) {
    const hint = missing.length === 1 && missing[0] === paths.mlScript ? '\nUse --skip-ml for treasury only.' : '';
    throw new Error(`Missing FP&A showcase prerequisites (check --mj and --fpna):\n${missing.join('\n')}${hint}`);
  }
}

export function validateReservesDistributionPolicy(policy, entities = ICF_FPNA_SHOWCASE_SPEC.entities) {
  if (!policy || typeof policy !== 'object') {
    throw new Error('Reserves distribution policy must be an object');
  }
  if (policy.cadence !== 'monthly') {
    throw new Error(`Reserves distribution policy cadence must be 'monthly' (got ${policy.cadence})`);
  }
  if (policy.floorType !== 'MonthsOfOpex') {
    throw new Error(`Reserves distribution policy floorType must be 'MonthsOfOpex' (got ${policy.floorType})`);
  }
  if (typeof policy.floorMonths !== 'number' || !Number.isFinite(policy.floorMonths) || policy.floorMonths <= 0) {
    throw new Error('Reserves distribution policy floorMonths must be a positive number');
  }
  if (!Number.isInteger(policy.lookaheadDays) || policy.lookaheadDays <= 0) {
    throw new Error('Reserves distribution policy lookaheadDays must be a positive integer');
  }
  if (!Number.isInteger(policy.distributionYearStartMonth) || policy.distributionYearStartMonth < 1 || policy.distributionYearStartMonth > 12) {
    throw new Error('Reserves distribution policy distributionYearStartMonth must be 1..12');
  }
  if (!Number.isInteger(policy.distributionYearStartDay) || policy.distributionYearStartDay < 1 || policy.distributionYearStartDay > 28) {
    throw new Error('Reserves distribution policy distributionYearStartDay must be 1..28');
  }
  if (!Number.isInteger(policy.openingCashMaxAgeDays) || policy.openingCashMaxAgeDays <= 0) {
    throw new Error('Reserves distribution policy openingCashMaxAgeDays must be a positive integer');
  }
  if (typeof policy.effectiveFrom !== 'string' || Number.isNaN(Date.parse(policy.effectiveFrom))) {
    throw new Error('Reserves distribution policy effectiveFrom must be a valid ISO timestamp');
  }
  if (!Array.isArray(policy.companies) || policy.companies.length === 0) {
    throw new Error('Reserves distribution policy requires at least one company baseline');
  }
  const entityByCode = new Map(entities.map((e) => [e.code, e]));
  const seen = new Set();
  for (const row of policy.companies) {
    const entity = entityByCode.get(row?.code);
    if (!entity) throw new Error(`Unknown reserves policy company code: ${row?.code}`);
    if (seen.has(row.code)) throw new Error(`Duplicate reserves policy company code: ${row.code}`);
    if (row.currency !== entity.currency) {
      throw new Error(`Reserves policy currency mismatch for ${row.code}: expected ${entity.currency}, got ${row.currency}`);
    }
    if (typeof row.monthlyOpexBaseline !== 'number' || !Number.isFinite(row.monthlyOpexBaseline) || row.monthlyOpexBaseline <= 0) {
      throw new Error(`Reserves policy monthlyOpexBaseline for ${row.code} must be positive`);
    }
    seen.add(row.code);
  }
  for (const entity of entities) {
    if (!seen.has(entity.code)) {
      throw new Error(`Reserves distribution policy is missing ICF entity ${entity.code}`);
    }
  }
  return policy;
}

/**
 * Compute the monthly reserve sweep above the forecasted high-water mark of
 * `floorMonths × monthlyOpexBaseline` (2× monthly OpEx for ICF).
 */
export function computeMonthlyReserveSweep(policy, companyCode, forecastedMinCash) {
  validateReservesDistributionPolicy(policy);
  if (typeof forecastedMinCash !== 'number' || !Number.isFinite(forecastedMinCash)) {
    throw new Error('forecastedMinCash must be a finite number');
  }
  const company = policy.companies.find((c) => c.code === companyCode);
  if (!company) throw new Error(`Unknown ICF company code: ${companyCode}`);
  const highWaterMarkFloor = Number((policy.floorMonths * company.monthlyOpexBaseline).toFixed(4));
  const sweepAmount = Number(Math.max(0, forecastedMinCash - highWaterMarkFloor).toFixed(4));
  return {
    companyCode: company.code,
    currency: company.currency,
    monthlyOpexBaseline: company.monthlyOpexBaseline,
    floorMonths: policy.floorMonths,
    highWaterMarkFloor,
    forecastedMinCash,
    sweepAmount,
  };
}

export function buildFpnaSeedPlan(opts, paths = resolveRepoPaths(opts), jsonOut = '<temp>/board-pack.json') {
  const { brandKitId, boardPack, reservesPolicy } = ICF_FPNA_SHOWCASE_SPEC;
  validateReservesDistributionPolicy(reservesPolicy);
  const steps = [
    { id: 'treasury', script: paths.seedScript, args: [] },
    {
      id: 'reserves-policy',
      name: reservesPolicy.name,
      cadence: reservesPolicy.cadence,
      floorType: reservesPolicy.floorType,
      floorMonths: reservesPolicy.floorMonths,
      lookaheadDays: reservesPolicy.lookaheadDays,
      companies: reservesPolicy.companies.map((c) => ({
        ...c,
        highWaterMarkFloor: c.monthlyOpexBaseline * reservesPolicy.floorMonths,
      })),
    },
  ];
  if (!opts.skipMl) {
    // The sibling seed must version the same ICF doc and slides IDs on reruns.
    // Collaboration homes, anchors and grants are keyed by those IDs, never by title.
    const args = ['--brand-kit-id', brandKitId, '--reuse-existing'];
    if (opts.sidecarUrl) args.push('--sidecar-url', opts.sidecarUrl);
    args.push('--json-out', jsonOut);
    steps.push({ id: 'ml', script: paths.mlScript, args });
    steps.push({
      id: 'link', spaces: boardPack.spaces, folder: boardPack.folder,
      grantEmails: [...new Set([...boardPack.grantEmails, ...(opts.presenters ?? [])])],
      requiredEmails: [...new Set([CLAIRE, MARCO, ...(opts.presenters ?? [])])],
    });
  }
  return { dryRun: opts.dryRun ?? false, steps };
}

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** Accept native results or named IDs. A bare ID list cannot identify both formats. */
export function boardPackArtifacts(summary) {
  const pack = summary?.boardPack ?? summary?.BoardPack ?? summary;
  if (!pack || [summary, pack].some((result) => result.Success === false || result.success === false)) {
    throw new Error('Board pack generation failed: ' + (pack?.ErrorMessage ?? summary?.ErrorMessage ?? 'unsuccessful result'));
  }
  const rows = pack.Artifacts ?? pack.artifacts ?? pack.boardPackArtifacts ?? [
    { format: 'doc', artifactId: pack.docArtifactId ?? pack.DocArtifactID, versionId: pack.docVersionId ?? pack.DocVersionID },
    { format: 'slides', artifactId: pack.slidesArtifactId ?? pack.SlidesArtifactID, versionId: pack.slidesVersionId ?? pack.SlidesVersionID },
  ].filter((row) => row.artifactId != null);
  if (!Array.isArray(rows)) throw new Error('Expected a board pack Artifacts array');
  const formats = ICF_FPNA_SHOWCASE_SPEC.boardPack.formats;
  const artifacts = new Map();
  for (const row of rows) {
    const format = row?.Format ?? row?.format;
    const id = row?.ArtifactID ?? row?.artifactId;
    const version = row?.VersionID ?? row?.versionId ?? row?.ArtifactVersionID ?? row?.artifactVersionId;
    if (!formats.includes(format) || typeof id !== 'string' || !UUID.test(id) ||
        (version != null && (typeof version !== 'string' || !UUID.test(version)))) {
      throw new Error('Invalid board pack format, ArtifactID or VersionID');
    }
    const artifactId = id.toUpperCase();
    const versionId = version?.toUpperCase() ?? null;
    const prior = artifacts.get(format);
    if (prior && (prior.artifactId !== artifactId || prior.versionId !== versionId)) {
      throw new Error(`Conflicting IDs or versions for board pack ${format}`);
    }
    artifacts.set(format, { format, artifactId, versionId });
  }
  if (formats.some((format) => !artifacts.has(format)) ||
      artifacts.get('doc').artifactId === artifacts.get('slides').artifactId) {
    throw new Error('Board pack requires distinct doc and slides artifacts');
  }
  return formats.map((format) => artifacts.get(format));
}

// Resolve the same open spaces during preflight and again inside the link transaction.
const TARGETS_SQL = `
  DECLARE @targets TABLE (Priority int PRIMARY KEY, SpaceID uniqueidentifier, SpaceTypeID uniqueidentifier, OwnerID uniqueidentifier);
  WITH ranked AS (
    SELECT ID, Name, SpaceTypeID, OwnerID,
      ROW_NUMBER() OVER (PARTITION BY Name ORDER BY __mj_CreatedAt ASC, ID ASC) AS rn
    FROM __mj_BizAppsCollaboration.Space
    WHERE ClosedAt IS NULL
  )
  INSERT @targets
    SELECT j.[key], s.ID, s.SpaceTypeID, s.OwnerID
    FROM OPENJSON(@spaces) j JOIN ranked s ON s.Name = j.value AND s.rn = 1;
  IF NOT EXISTS (SELECT 1 FROM @targets) THROW 50002, 'No open FP&A target space. Run spaces:load first.', 1;
`;

// As in link-showcase-artifacts.mjs, a record has ONE SpaceItem home. Link it
// from the other spaces via non-primary anchors, leaving committee anchors intact.
// These FP&A-owned artifacts use direct grants. Changing the delegate to the
// home space would deny editors who are not seated there, even with CanEdit.
const LINK_SQL = `
  SET NOCOUNT ON;
  SET XACT_ABORT ON;
  BEGIN TRANSACTION;

  DECLARE @entity uniqueidentifier = (SELECT ID FROM __mj.Entity WHERE Name = 'MJ: Artifacts');
  IF @entity IS NULL THROW 50001, 'MJ: Artifacts is not installed.', 1;

  ${TARGETS_SQL}
  DECLARE @editors TABLE (UserID uniqueidentifier PRIMARY KEY, Email nvarchar(320));
  INSERT @editors
    SELECT u.ID, LOWER(u.Email) FROM __mj.[User] u
    WHERE u.IsActive = 1 AND (
      LOWER(u.Email) IN (SELECT value FROM OPENJSON(@emails))
      OR EXISTS (
        SELECT 1 FROM __mj.UserRole ur JOIN __mj.Role r ON r.ID = ur.RoleID
        WHERE ur.UserID = u.ID AND r.Name IN ('Finance', 'Senior Finance (AR)', 'CFO')
      )
    );
  IF EXISTS (SELECT value FROM OPENJSON(@requiredEmails) EXCEPT SELECT Email FROM @editors)
    THROW 50003, 'Missing active FP&A editor. Check Claire, Marco and --presenter.', 1;

  -- Check each version belongs to the reported document or deck. ID-only
  -- summaries use its latest version. A stale or foreign ID fails the batch.
  DECLARE @packs TABLE (ArtifactID uniqueidentifier PRIMARY KEY, VersionID uniqueidentifier, RecordID nvarchar(450));
  INSERT @packs
    SELECT a.ID, v.ID, CONCAT('ID|', UPPER(CONVERT(nvarchar(36), a.ID)))
    FROM OPENJSON(@artifacts) WITH ([format] nvarchar(10), artifactId uniqueidentifier, versionId uniqueidentifier) j
    JOIN __mj.Artifact a ON a.ID = j.artifactId
    JOIN __mj.ArtifactType t ON t.ID = a.TypeID AND t.Name =
      CASE j.[format] WHEN 'doc' THEN 'Markdown Document' WHEN 'slides' THEN 'Presentation' END
    CROSS APPLY (
      SELECT TOP 1 av.ID FROM __mj.ArtifactVersion av
      WHERE av.ArtifactID = a.ID AND (j.versionId IS NULL OR av.ID = j.versionId)
      ORDER BY av.VersionNumber DESC
    ) v;
  IF (SELECT COUNT(*) FROM @packs) <> (SELECT COUNT(*) FROM OPENJSON(@artifacts))
    THROW 50004, 'Board pack artifact or version not found in this database.', 1;

  INSERT __mj_BizAppsCollaboration.SpaceItem
    (ID, SpaceID, EntityID, RecordID, Band, PromotedAt, PromotedByUserID, Folder, ArtifactVersionID)
    SELECT NEWID(), h.SpaceID, @entity, p.RecordID, 'Shared', SYSDATETIMEOFFSET(), h.OwnerID, @folder, p.VersionID
    FROM @packs p CROSS JOIN (SELECT TOP 1 * FROM @targets ORDER BY Priority) h
    WHERE NOT EXISTS (
      SELECT 1 FROM __mj_BizAppsCollaboration.SpaceItem i WITH (UPDLOCK, HOLDLOCK)
      WHERE i.EntityID = @entity AND i.RecordID IN (p.RecordID, CONVERT(nvarchar(36), p.ArtifactID))
    );

  UPDATE i SET ArtifactVersionID = p.VersionID
    FROM __mj_BizAppsCollaboration.SpaceItem i JOIN @targets s ON s.SpaceID = i.SpaceID
    JOIN @packs p ON i.RecordID IN (p.RecordID, CONVERT(nvarchar(36), p.ArtifactID))
    WHERE i.EntityID = @entity AND i.Folder = @folder AND (i.ArtifactVersionID IS NULL OR i.ArtifactVersionID <> p.VersionID);

  INSERT __mj_BizAppsCollaboration.SpaceAnchor (ID, SpaceID, SpaceTypeID, EntityID, RecordID, Role, IsPrimary, Sequence)
    SELECT NEWID(), s.SpaceID, s.SpaceTypeID, @entity, p.RecordID, @folder, 0, 0
    FROM @targets s CROSS JOIN @packs p
    WHERE NOT EXISTS (
      SELECT 1 FROM __mj_BizAppsCollaboration.SpaceItem i
      WHERE i.SpaceID = s.SpaceID AND i.EntityID = @entity AND i.RecordID IN (p.RecordID, CONVERT(nvarchar(36), p.ArtifactID))
    ) AND NOT EXISTS (
      SELECT 1 FROM __mj_BizAppsCollaboration.SpaceAnchor a WITH (UPDLOCK, HOLDLOCK)
      WHERE a.SpaceID = s.SpaceID AND a.EntityID = @entity AND a.RecordID = p.RecordID AND a.Role = @folder
    );

  INSERT __mj.ArtifactPermission (ID, ArtifactID, UserID, CanRead, CanEdit, CanDelete, CanShare)
    SELECT NEWID(), p.ArtifactID, e.UserID, 1, 1, 0, 1 FROM @packs p CROSS JOIN @editors e
    WHERE NOT EXISTS (
      SELECT 1 FROM __mj.ArtifactPermission a WITH (UPDLOCK, HOLDLOCK)
      WHERE a.ArtifactID = p.ArtifactID AND a.UserID = e.UserID
    );
  UPDATE a SET CanRead = 1, CanEdit = 1, CanShare = 1
    FROM __mj.ArtifactPermission a JOIN @packs p ON p.ArtifactID = a.ArtifactID JOIN @editors e ON e.UserID = a.UserID
    WHERE a.CanRead = 0 OR a.CanEdit = 0 OR a.CanShare = 0;

  -- On replay an artifact may already have a home, even if target priority has changed.
  -- Include its active owner even when there is no separate membership row.
  DECLARE @readers TABLE (ArtifactID uniqueidentifier, UserID uniqueidentifier, PRIMARY KEY (ArtifactID, UserID));
  INSERT @readers
    SELECT DISTINCT p.ArtifactID, u.ID
    FROM @packs p
    JOIN __mj_BizAppsCollaboration.SpaceItem i ON i.EntityID = @entity
      AND i.RecordID IN (p.RecordID, CONVERT(nvarchar(36), p.ArtifactID))
    JOIN __mj_BizAppsCollaboration.Space home ON home.ID = i.SpaceID
    CROSS APPLY (
      SELECT home.OwnerID AS UserID
      UNION ALL
      SELECT m.UserID FROM __mj_BizAppsCollaboration.SpaceMember m
      WHERE m.SpaceID = home.ID AND m.Status = 'Active'
    ) members
    JOIN __mj.[User] u ON u.ID = members.UserID AND u.IsActive = 1
    WHERE NOT EXISTS (SELECT 1 FROM @editors e WHERE e.UserID = u.ID);

  INSERT __mj.ArtifactPermission (ID, ArtifactID, UserID, CanRead, CanEdit, CanDelete, CanShare)
    SELECT NEWID(), r.ArtifactID, r.UserID, 1, 0, 0, 0 FROM @readers r
    WHERE NOT EXISTS (
      SELECT 1 FROM __mj.ArtifactPermission a WITH (UPDLOCK, HOLDLOCK)
      WHERE a.ArtifactID = r.ArtifactID AND a.UserID = r.UserID
    );
  -- Repair read access without downgrading existing explicit rights.
  UPDATE a SET CanRead = 1
    FROM __mj.ArtifactPermission a JOIN @readers r ON r.ArtifactID = a.ArtifactID AND r.UserID = a.UserID
    WHERE a.CanRead = 0;

  COMMIT TRANSACTION;
  SELECT Priority, (SELECT COUNT(*) FROM @editors) AS Editors FROM @targets ORDER BY Priority;
`;

async function mjApiJson(url, options = {}, timeoutMs = 10000) {
  try {
    const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (err) {
    throw new Error(`MJAPI preflight failed at ${url}: ${err.message}. Check MJAPI_URL and restart MJAPI against DB_DATABASE=${process.env.DB_DATABASE}.`);
  }
}

// /healthcheck only reports readiness. Use the server's default dev user (Claire
// may not exist yet) for an uncached read that only succeeds on the expected DB.
async function verifyApiDatabase(api, database) {
  const headers = { 'Content-Type': 'application/json' };
  const login = await mjApiJson(`${api}/auth/dev-login`, { method: 'POST', headers, body: '{}' });
  if (!login.token) throw new Error('MJAPI preflight requires a working development login.');
  const query = 'query CheckDatabase($input: RunDynamicViewInput!) { RunDynamicView(input: $input) { Success RowCount ErrorMessage } }';
  const input = {
    EntityName: 'MJ: Applications', Fields: ['ID'], MaxRows: 1, BypassCache: true,
    ExtraFilter: `DB_NAME() = N'${database.replaceAll("'", "''")}'`,
  };
  const result = await mjApiJson(`${api}/`, {
    method: 'POST', headers: { ...headers, Authorization: `Bearer ${login.token}` },
    body: JSON.stringify({ query, variables: { input } }),
  });
  const view = result.data?.RunDynamicView;
  if (result.errors?.length || !view?.Success || view.RowCount !== 1) {
    const reason = result.errors?.[0]?.message || view?.ErrorMessage || 'no matching database';
    throw new Error(`MJAPI database check failed (${reason}). Restart MJAPI with DB_DATABASE=${database}.`);
  }
}

async function preflight(sql, pool, env, opts) {
  if (!env.DB_DATABASE?.trim()) throw new Error('Set DB_DATABASE to the target demo database before loading FP&A.');
  await mjApiJson(`${env.MJAPI_URL}/healthcheck`, {}, 650);
  await pool.connect();
  const { recordset } = await pool.request().query('SELECT DB_NAME() AS DatabaseName');
  const database = recordset[0]?.DatabaseName;
  if (database !== env.DB_DATABASE) {
    throw new Error(`SQL Server connected to ${database}, expected DB_DATABASE=${env.DB_DATABASE}.`);
  }
  console.log(`FP&A database: ${database}. Checking MJAPI at ${env.MJAPI_URL}.`);
  await verifyApiDatabase(env.MJAPI_URL, database);

  const presenters = opts.presenters.filter((email) => !TREASURY_PERSONAS.has(email));
  if (presenters.length) {
    const { recordset: missing } = await pool.request()
      .input('presenters', sql.NVarChar(sql.MAX), JSON.stringify(presenters))
      .query(`
        SELECT value AS Email FROM OPENJSON(@presenters)
        EXCEPT SELECT LOWER(Email) FROM __mj.[User] WHERE IsActive = 1;
      `);
    if (missing.length) throw new Error(`Missing active --presenter: ${missing.map((row) => row.Email).join(', ')}`);
  }
  if (!opts.skipMl) {
    await pool.request()
      .input('spaces', sql.NVarChar(sql.MAX), JSON.stringify(ICF_FPNA_SHOWCASE_SPEC.boardPack.spaces))
      .query(TARGETS_SQL);
  }
}

// Idempotently enforce ICF's nonprofit 2× monthly OpEx Reserves Distribution Policy
// across all three ICF companies (updating active rows in-place so existing
// DistributionBatch foreign keys stay intact).
const APPLY_RESERVES_POLICY_SQL = `
  SET NOCOUNT ON;
  SET XACT_ABORT ON;
  BEGIN TRANSACTION;

  DECLARE @desired TABLE (
    CompanyCode nvarchar(50) PRIMARY KEY,
    CompanyID uniqueidentifier NOT NULL,
    MonthlyOpexBaseline decimal(19, 4) NOT NULL
  );

  INSERT @desired (CompanyCode, CompanyID, MonthlyOpexBaseline)
    SELECT j.code, cp.ID, j.monthlyOpexBaseline
    FROM OPENJSON(@reservesPolicies) WITH (
      code nvarchar(50) '$.code',
      monthlyOpexBaseline decimal(19, 4) '$.monthlyOpexBaseline'
    ) j
    JOIN __mj_BizAppsAccounting.CompanyProfile cp ON cp.CompanyCode = j.code;

  IF (SELECT COUNT(*) FROM @desired) <> (SELECT COUNT(*) FROM OPENJSON(@reservesPolicies))
    THROW 50005, 'Missing ICF company profile for Reserves Distribution Policy. Run treasury seed first.', 1;

  UPDATE dp SET
    FloorType = @floorType,
    FloorAmount = NULL,
    FloorMonths = @floorMonths,
    MonthlyOpexBaseline = d.MonthlyOpexBaseline,
    LookaheadDays = @lookaheadDays,
    DistributionYearStartMonth = @yearStartMonth,
    DistributionYearStartDay = @yearStartDay,
    OpeningCashMaxAgeDays = @openingCashMaxAgeDays,
    ScopeType = @scopeType,
    Status = 'Active'
  FROM __mj_BizAppsFPNA.DistributionPolicy dp
  JOIN @desired d ON d.CompanyID = dp.CompanyID
  WHERE dp.Status = 'Active';

  INSERT __mj_BizAppsFPNA.DistributionPolicy
    (ID, CompanyID, FloorType, FloorAmount, FloorMonths, MonthlyOpexBaseline,
     LookaheadDays, DistributionYearStartMonth, DistributionYearStartDay,
     EffectiveFrom, OpeningCashMaxAgeDays, ScopeType, Status)
    SELECT NEWID(), d.CompanyID, @floorType, NULL, @floorMonths, d.MonthlyOpexBaseline,
      @lookaheadDays, @yearStartMonth, @yearStartDay,
      @effectiveFrom, @openingCashMaxAgeDays, @scopeType, 'Active'
    FROM @desired d
    WHERE NOT EXISTS (
      SELECT 1 FROM __mj_BizAppsFPNA.DistributionPolicy dp WITH (UPDLOCK, HOLDLOCK)
      WHERE dp.CompanyID = d.CompanyID AND dp.Status = 'Active'
    );

  COMMIT TRANSACTION;
  SELECT CompanyCode, MonthlyOpexBaseline, (MonthlyOpexBaseline * @floorMonths) AS ReserveFloor
  FROM @desired
  ORDER BY CompanyCode;
`;

async function applyReservesDistributionPolicy(sql, pool, policy) {
  validateReservesDistributionPolicy(policy);
  const { recordset } = await pool.request()
    .input('reservesPolicies', sql.NVarChar(sql.MAX), JSON.stringify(policy.companies))
    .input('floorType', sql.NVarChar(20), policy.floorType)
    .input('floorMonths', sql.Decimal(9, 4), policy.floorMonths)
    .input('lookaheadDays', sql.Int, policy.lookaheadDays)
    .input('yearStartMonth', sql.TinyInt, policy.distributionYearStartMonth)
    .input('yearStartDay', sql.TinyInt, policy.distributionYearStartDay)
    .input('openingCashMaxAgeDays', sql.Int, policy.openingCashMaxAgeDays)
    .input('scopeType', sql.NVarChar(20), policy.scopeType)
    .input('effectiveFrom', sql.DateTimeOffset, new Date(policy.effectiveFrom))
    .query(APPLY_RESERVES_POLICY_SQL);
  console.log(
    `Applied ${policy.name} (${policy.floorMonths}× OpEx, ${policy.lookaheadDays}-day monthly sweep) across ${recordset.length} ICF companies.`,
  );
}

async function linkBoardPack(sql, pool, step, artifacts) {
  const { recordset } = await pool.request()
    .input('spaces', sql.NVarChar(sql.MAX), JSON.stringify(step.spaces))
    .input('emails', sql.NVarChar(sql.MAX), JSON.stringify(step.grantEmails))
    .input('requiredEmails', sql.NVarChar(sql.MAX), JSON.stringify(step.requiredEmails))
    .input('artifacts', sql.NVarChar(sql.MAX), JSON.stringify(artifacts))
    .input('folder', sql.NVarChar, step.folder)
    .query(LINK_SQL);
  const linked = new Set(recordset.map((row) => step.spaces[row.Priority]));
  for (const space of step.spaces) if (!linked.has(space)) console.warn(`Skip missing or closed space: ${space}`);
  console.log(`Linked ${artifacts.length} board pack artifacts across ${linked.size} spaces for ${recordset[0].Editors} editors.`);
}

// Stream training logs without buffering the whole run. Capture only a tagged
// summary, never an arbitrary JSON log line that might contain unrelated IDs.
async function runSeed(step, paths, env) {
  console.log(`Running ${step.script}`);
  const child = spawn(process.execPath, [step.script, ...step.args], {
    cwd: paths.fpna, env, stdio: ['ignore', 'pipe', 'inherit'],
  });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  let marker;
  lines.on('line', (line) => {
    const match = /^(?:ICF_)?FPNA_(?:ML_|SHOWCASE_)?(?:SUMMARY|JSON)[:=]\s*(.+)$/.exec(line);
    if (match) marker = match[1];
    else console.log(line);
  });
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${step.script} failed (${signal ?? `exit ${code}`})`));
    });
  });
  return marker;
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const paths = resolveRepoPaths(opts);
  if (opts.dryRun) {
    console.log(JSON.stringify(buildFpnaSeedPlan(opts, paths), null, 2));
    return;
  }

  validateShowcasePrerequisites(paths, opts);
  const envPath = resolve(process.env.MJ_ENV_PATH ?? join(paths.mj, '.env'));
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const env = {
    ...process.env, MJ_DIR: paths.mj, MJAPI_PACKAGE_JSON: paths.mjApiPackage, MJ_ENV_PATH: envPath,
    MJAPI_URL: (process.env.MJAPI_URL || `http://localhost:${process.env.GRAPHQL_PORT || 4000}`).replace(/\/+$/, ''),
    // The treasury seed uses this address to upsert Claire's *owner* persona.
    // A presenter is an additional editor, never a replacement for Claire.
    MJ_DEV_AUTH_DEFAULT_EMAIL: CLAIRE,
    ICF_FPNA_SHOWCASE_SPEC: JSON.stringify(ICF_FPNA_SHOWCASE_SPEC),
  };
  const sql = createRequire(join(paths.mj, 'packages/MetadataSync/package.json'))('mssql');
  const pool = new sql.ConnectionPool({
    server: env.DB_HOST ?? 'localhost', port: Number(env.DB_PORT ?? 1433),
    database: env.DB_DATABASE, user: env.DB_USERNAME, password: env.DB_PASSWORD,
    requestTimeout: 60000,
    options: { encrypt: false, trustServerCertificate: /^(y|true|1)$/i.test(env.DB_TRUST_SERVER_CERTIFICATE ?? 'true') },
  });
  let temp;
  try {
    await preflight(sql, pool, env, opts);
    if (!opts.skipMl) temp = mkdtempSync(join(tmpdir(), 'icf-fpna-'));
    const jsonOut = temp && join(temp, 'board-pack.json');
    const { steps } = buildFpnaSeedPlan(opts, paths, jsonOut);
    const [treasury, , ml, link] = steps;
    await runSeed(treasury, paths, env);
    await applyReservesDistributionPolicy(sql, pool, ICF_FPNA_SHOWCASE_SPEC.reservesPolicy);
    if (opts.skipMl) {
      console.log('Treasury only (--skip-ml). Skipped training, board pack generation and linking.');
      return;
    }
    const marker = await runSeed(ml, paths, env);
    const summary = isFile(jsonOut) ? readFileSync(jsonOut, 'utf8') : marker;
    if (!summary?.trim()) throw new Error('ML seed returned no board pack summary. Expected --json-out or FPNA_ML_SUMMARY.');
    await linkBoardPack(sql, pool, link, boardPackArtifacts(JSON.parse(summary)));
  } finally {
    if (temp) rmSync(temp, { recursive: true, force: true });
    await pool.close();
  }
}

const isMainModule = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMainModule) {
  main().catch((err) => {
    console.error('FP&A showcase failed:', err.message);
    process.exitCode = 1;
  });
}

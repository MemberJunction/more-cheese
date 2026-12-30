#!/usr/bin/env node
/**
 * More Cheese Stacked Record Digests Validation Gate.
 *
 * Uses Node 24 built-ins only so it runs cleanly in CI before `npm ci`.
 * Validates:
 *  1. Exact canonical metadata parity for all 3 Digest Types & 16 Source Contributors
 *     across all 6 merged BizApps repositories (UUID, TypeKey, Name, SourceKey, ProviderKey,
 *     OwnerApp, Sequence, TrustTier, and budgets).
 *  2. Referential integrity of every `generated` target and evidence record against `generated/`
 *     (and mandatory presence of all referenced generated directories + company ID).
 *  3. Exact provider-aligned SHA-256 `contentFingerprint` (`sales-json-v1` vs `newline-v1`),
 *     exact `sourceEntityName:sourceRecordId` locator, and structured-field excerpt parity.
 *  4. Strict ISO-8601 calendar validation and `asOfAtISO` boundary enforcement.
 *  5. Scoped opt-in consent provenance on every demo.
 *  6. Public-cleanliness OPSEC over decoded string values without printing sensitive matches.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, '..');

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const STRICT_ISO_DATE_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(?:Z|([+-])(\d{2}):(\d{2})))?$/;

const CANONICAL_DIGEST_TYPES = Object.freeze([
  { id: '49A96E4D-F633-41F8-A0C3-ACA8FD58D679', typeKey: 'common.person.professional', name: 'Person Professional Dossier', entityName: 'MJ_BizApps_Common: People', ownerApp: 'BizApps Common', maxCostUSD: 0.35, maxDurationSeconds: 45, maxDepth: 2, maxRecords: 60, identityMatchThreshold: 0.85 },
  { id: '15E94300-9094-4DAF-9A46-7EA3B260782C', typeKey: 'common.organization.profile', name: 'Organization Profile Dossier', entityName: 'MJ_BizApps_Common: Organizations', ownerApp: 'BizApps Common', maxCostUSD: 0.4, maxDurationSeconds: 45, maxDepth: 2, maxRecords: 80, identityMatchThreshold: 0.85 },
  { id: '51D13EC4-7DBF-48EB-98EA-850EDB2FDA32', typeKey: 'sales.deal.briefing', name: 'Sales Deal Briefing', entityName: 'MJ_BizApps_Sales: Deals', ownerApp: 'BizApps Sales', maxCostUSD: 0.35, maxDurationSeconds: 45, maxDepth: 2, maxRecords: 50, identityMatchThreshold: 0.85 },
]);

const CANONICAL_SOURCES = Object.freeze([
  { id: '758B6E19-7CB3-4DE7-8DD9-831F5EC4EC6E', digestTypeKey: 'common.person.professional', sourceKey: 'common.person.relationships', providerKey: 'common.person.relationships', ownerApp: 'BizApps Common', sequence: 10, trustTier: 'High' },
  { id: '97320903-F416-41E3-A276-9CCC7D4CB91D', digestTypeKey: 'common.person.professional', sourceKey: 'common.party.activities', providerKey: 'common.party.activities', ownerApp: 'BizApps Common', sequence: 20, trustTier: 'High' },
  { id: '17DD4947-B25D-4DB9-8A9D-DE69EFB3D2E5', digestTypeKey: 'common.organization.profile', sourceKey: 'common.org.people', providerKey: 'common.org.people', ownerApp: 'BizApps Common', sequence: 10, trustTier: 'High' },
  { id: 'D48C3ADA-7005-46F6-AD0E-EA02B62D9434', digestTypeKey: 'common.organization.profile', sourceKey: 'common.org.relationships', providerKey: 'common.org.relationships', ownerApp: 'BizApps Common', sequence: 20, trustTier: 'High' },
  { id: 'AB4075B9-CD13-46ED-A9CE-D7D4D9033178', digestTypeKey: 'common.organization.profile', sourceKey: 'common.party.activities', providerKey: 'common.party.activities', ownerApp: 'BizApps Common', sequence: 30, trustTier: 'High' },
  { id: '238B5ABE-B831-458C-AEB0-0D31A7323CBA', digestTypeKey: 'common.organization.profile', sourceKey: 'sales.org.deals', providerKey: 'sales.org.deals', ownerApp: 'BizApps Sales', sequence: 40, trustTier: 'High' },
  { id: 'C3802AF3-D59A-433B-8F75-1C90C7B5A221', digestTypeKey: 'common.person.professional', sourceKey: 'sales.person.deals', providerKey: 'sales.person.deals', ownerApp: 'BizApps Sales', sequence: 40, trustTier: 'High' },
  { id: '57869BE1-3B1B-4ACD-81BF-BA9B0270EC06', digestTypeKey: 'sales.deal.briefing', sourceKey: 'sales.deal.briefing.context', providerKey: 'sales.deal.briefing.context', ownerApp: 'BizApps Sales', sequence: 10, trustTier: 'High' },
  { id: '9FF559EE-17CF-40CA-8F9E-F8160E7E6C4B', digestTypeKey: 'common.organization.profile', sourceKey: 'contracts.org.active', providerKey: 'contracts.org.active', ownerApp: 'BizApps Contracts', sequence: 50, trustTier: 'High' },
  { id: 'E2C680D5-F909-4369-83EB-E4EFFD3E4829', digestTypeKey: 'common.person.professional', sourceKey: 'contracts.person.signatory', providerKey: 'contracts.person.signatory', ownerApp: 'BizApps Contracts', sequence: 50, trustTier: 'High' },
  { id: 'C073CA4D-99EE-4E84-9D35-DFBAA8B87F47', digestTypeKey: 'common.person.professional', sourceKey: 'tasks.party.open', providerKey: 'tasks.party.open', ownerApp: 'BizApps Tasks', sequence: 60, trustTier: 'High' },
  { id: '0D5EE5F5-F397-4960-8661-467D08E84469', digestTypeKey: 'common.organization.profile', sourceKey: 'tasks.party.open', providerKey: 'tasks.party.open', ownerApp: 'BizApps Tasks', sequence: 60, trustTier: 'High' },
  { id: '29227AFB-6FC2-47AE-9A49-C0CD4EF3E8A1', digestTypeKey: 'common.organization.profile', sourceKey: 'issues.org.recent', providerKey: 'issues.org.recent', ownerApp: 'BizApps Issues', sequence: 70, trustTier: 'High' },
  { id: 'BB8ADBB2-FE36-4B7F-8A10-9673ECECE418', digestTypeKey: 'common.person.professional', sourceKey: 'issues.person.recent', providerKey: 'issues.person.recent', ownerApp: 'BizApps Issues', sequence: 70, trustTier: 'High' },
  { id: 'BF079870-1291-43EF-A111-DFC7674A47F4', digestTypeKey: 'common.person.professional', sourceKey: 'marketing.person.engagement', providerKey: 'marketing.person.engagement', ownerApp: 'BizApps Marketing', sequence: 80, trustTier: 'Medium' },
  { id: '718BA6F0-1264-4307-83B7-5FDDC5EA7855', digestTypeKey: 'common.organization.profile', sourceKey: 'marketing.org.engagement', providerKey: 'marketing.org.engagement', ownerApp: 'BizApps Marketing', sequence: 80, trustTier: 'Medium' },
]);

const APPROVED_EMAIL_DOMAINS = new Set([
  'morecheese.example',
  'morecheese.org',
  'lakemail.example',
  'alpinevat.example',
  'nowhere.com',
]);
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;
const SECRET_MARKER_REGEX = /\b(client-secret|sk-proj-[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/i;
const FORBIDDEN_BRANDING_REGEX = new RegExp(`\\b(${['vis' + 'io', 'lucid' + 'chart'].join('|')})\\b`, 'i');
const FORBIDDEN_PERSONAL_DATA_REGEX = new RegExp(`\\b(${['am' + 'ith', 'blue' + '\\s+cyp' + 'ress'].join('|')})\\b`, 'i');

function parseStrictIsoMs(raw) {
  if (typeof raw !== 'string') return NaN;
  const trimmed = raw.trim();
  const match = STRICT_ISO_DATE_RE.exec(trimmed);
  if (!match) return NaN;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const hh = match[4] != null ? Number(match[4]) : 0;
  const mm = match[5] != null ? Number(match[5]) : 0;
  const ss = match[6] != null ? Number(match[6]) : 0;
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mm > 59 || ss > 59) return NaN;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return NaN;
  return Date.parse(trimmed);
}

function computeFingerprint(algo, locator, excerpt, dateISO) {
  if (algo === 'sales-json-v1') {
    const payload = JSON.stringify({
      EvidenceLocator: locator,
      ExcerptText: excerpt,
      SourceDateISO: dateISO ?? null,
    });
    return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
  }
  return crypto.createHash('sha256').update(`${locator}\n${excerpt}\n${dateISO ?? ''}`, 'utf8').digest('hex');
}

function renderFields(fields) {
  return Object.entries(fields ?? {})
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim().length > 0)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join('; ');
}

function scanDecodedStrings(node, pathLabel, errors) {
  if (typeof node === 'string') {
    let m;
    EMAIL_REGEX.lastIndex = 0;
    while ((m = EMAIL_REGEX.exec(node)) !== null) {
      if (!APPROVED_EMAIL_DOMAINS.has(m[1].toLowerCase())) {
        errors.push(`Public-cleanliness violation at '${pathLabel}': unapproved email domain`);
      }
    }
    if (SECRET_MARKER_REGEX.test(node)) {
      errors.push(`Public-cleanliness violation at '${pathLabel}': secret token marker detected`);
    }
    if (FORBIDDEN_BRANDING_REGEX.test(node)) {
      errors.push(`Public-cleanliness violation at '${pathLabel}': forbidden third-party branding detected`);
    }
    if (FORBIDDEN_PERSONAL_DATA_REGEX.test(node)) {
      errors.push(`Public-cleanliness violation at '${pathLabel}': personal/company name marker detected`);
    }
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, idx) => scanDecodedStrings(item, `${pathLabel}[${idx}]`, errors));
    return;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      scanDecodedStrings(v, `${pathLabel}.${k}`, errors);
    }
  }
}

function collectPrimaryKeysRecursive(node, ids) {
  if (Array.isArray(node)) {
    for (const item of node) collectPrimaryKeysRecursive(item, ids);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const id = node.primaryKey?.ID;
  if (typeof id === 'string') {
    ids.add(id.toLowerCase());
  }
  if (node.relatedEntities && typeof node.relatedEntities === 'object') {
    for (const rel of Object.values(node.relatedEntities)) {
      collectPrimaryKeysRecursive(rel, ids);
    }
  }
}

function loadGeneratedIds(repoRoot, subDir) {
  const dir = path.join(repoRoot, 'generated', subDir);
  if (!fs.existsSync(dir)) return null;
  const ids = new Set();
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.json') || file === '.mj-sync.json') continue;
    const rows = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    collectPrimaryKeysRecursive(rows, ids);
  }
  return ids;
}

export function validateMoreCheeseRecordDigests(repoRoot = DEFAULT_ROOT) {
  const errors = [];
  const bundlePath = path.join(repoRoot, 'data', 'record-digests', 'icf-record-digests-demo.json');
  if (!fs.existsSync(bundlePath)) {
    return { valid: false, errors: [`Missing ${bundlePath}`], summary: null };
  }

  let bundle;
  try {
    bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8'));
  } catch (err) {
    return { valid: false, errors: [`Invalid JSON at ${bundlePath}: ${err.message}`], summary: null };
  }

  scanDecodedStrings(bundle, '$', errors);

  if (bundle.schemaVersion !== 1) {
    errors.push(`Expected schemaVersion 1, got ${String(bundle.schemaVersion)}`);
  }
  const asOfMs = parseStrictIsoMs(bundle.asOfAtISO);
  if (Number.isNaN(asOfMs)) {
    errors.push(`Invalid asOfAtISO: '${String(bundle.asOfAtISO)}'`);
  }

  // Canonical Digest Types parity (M1 + L1)
  const actualTypesById = new Map((bundle.digestTypes ?? []).map((dt) => [String(dt.id ?? '').toLowerCase(), dt]));
  if ((bundle.digestTypes ?? []).length !== CANONICAL_DIGEST_TYPES.length) {
    errors.push(`Expected ${CANONICAL_DIGEST_TYPES.length} digestTypes, got ${(bundle.digestTypes ?? []).length}`);
  }
  const seenIds = new Set();
  for (const expected of CANONICAL_DIGEST_TYPES) {
    const actual = actualTypesById.get(expected.id.toLowerCase());
    if (!actual) {
      errors.push(`Missing canonical digestType '${expected.typeKey}' (${expected.id})`);
      continue;
    }
    seenIds.add(expected.id.toLowerCase());
    for (const key of ['typeKey', 'name', 'entityName', 'ownerApp', 'maxCostUSD', 'maxDurationSeconds', 'maxDepth', 'maxRecords', 'identityMatchThreshold']) {
      if (actual[key] !== expected[key]) {
        errors.push(`digestType '${expected.typeKey}' field '${key}' mismatch: expected '${expected[key]}', got '${actual[key]}'`);
      }
    }
  }

  // Canonical Source Contributors parity (M1)
  const actualSourcesById = new Map((bundle.sourceContributors ?? []).map((s) => [String(s.id ?? '').toLowerCase(), s]));
  if ((bundle.sourceContributors ?? []).length !== CANONICAL_SOURCES.length) {
    errors.push(`Expected ${CANONICAL_SOURCES.length} sourceContributors, got ${(bundle.sourceContributors ?? []).length}`);
  }
  const sourceByTypeAndKey = new Map();
  const contributorApps = new Set();
  for (const expected of CANONICAL_SOURCES) {
    const actual = actualSourcesById.get(expected.id.toLowerCase());
    if (!actual) {
      errors.push(`Missing canonical sourceContributor '${expected.sourceKey}' (${expected.id})`);
      continue;
    }
    const norm = expected.id.toLowerCase();
    if (seenIds.has(norm)) errors.push(`Duplicate UUID: ${expected.id}`);
    seenIds.add(norm);
    for (const key of ['digestTypeKey', 'sourceKey', 'providerKey', 'ownerApp', 'sequence', 'trustTier']) {
      if (actual[key] !== expected[key]) {
        errors.push(`sourceContributor '${expected.sourceKey}' field '${key}' mismatch: expected '${expected[key]}', got '${actual[key]}'`);
      }
    }
    if (!Array.isArray(actual.allowedFields) || actual.allowedFields.length === 0) {
      errors.push(`sourceContributor '${expected.sourceKey}' must declare non-empty allowedFields`);
    }
    sourceByTypeAndKey.set(`${actual.digestTypeKey}::${actual.sourceKey}`, actual);
    contributorApps.add(actual.ownerApp);
  }

  // Verify companyId & generated directories exist when generated/ is present in repoRoot
  const hasGeneratedTree = fs.existsSync(path.join(repoRoot, 'generated'));
  const generatedCache = new Map();
  const checkGeneratedId = (dirName, recordId, label) => {
    if (!hasGeneratedTree) return;
    if (!generatedCache.has(dirName)) {
      generatedCache.set(dirName, loadGeneratedIds(repoRoot, dirName));
    }
    const ids = generatedCache.get(dirName);
    if (!ids) {
      errors.push(`${label}: required generated directory 'generated/${dirName}' is missing`);
      return;
    }
    if (!ids.has(String(recordId).toLowerCase())) {
      errors.push(`${label}: record ID '${recordId}' not found in generated/${dirName}`);
    }
  };
  const allGeneratedIds = new Set();
  if (hasGeneratedTree) {
    for (const entry of fs.readdirSync(path.join(repoRoot, 'generated'), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dirIds = loadGeneratedIds(repoRoot, entry.name);
      if (dirIds) {
        for (const id of dirIds) allGeneratedIds.add(id);
      }
    }
  }
  checkGeneratedId('companies', bundle.companyId, 'bundle.companyId');

  let totalEvidence = 0;
  for (const demo of bundle.demos ?? []) {
    if (!UUID_REGEX.test(String(demo.targetRecordId ?? ''))) {
      errors.push(`Demo '${demo.code}' has invalid targetRecordId`);
    } else {
      checkGeneratedId(demo.generatedSourceDir, demo.targetRecordId, `Demo '${demo.code}' target`);
    }
    if (!demo.consentRecord || !['OptedIn', 'OptedOut', 'Unknown'].includes(demo.consentRecord.scopedConsentStatus)) {
      errors.push(`Demo '${demo.code}' missing valid consentRecord`);
    }

    const seenEvIds = new Set();
    for (const ev of demo.evidence ?? []) {
      totalEvidence += 1;
      const normEvId = String(ev.evidenceId ?? '').toLowerCase();
      if (seenEvIds.has(normEvId)) {
        errors.push(`Demo '${demo.code}' duplicate evidenceId '${ev.evidenceId}'`);
      }
      seenEvIds.add(normEvId);

      const pair = `${demo.digestTypeKey}::${ev.sourceKey}`;
      const src = sourceByTypeAndKey.get(pair);
      if (!src) {
        errors.push(`Demo '${demo.code}' evidence '${ev.evidenceId}' uses undeclared source '${pair}'`);
      }
      const expectedLocator = `${ev.sourceEntityName}:${ev.sourceRecordId}`;
      if (ev.evidenceLocator !== expectedLocator) {
        errors.push(`Demo '${demo.code}' evidence '${ev.evidenceId}' locator mismatch`);
      }
      const expectedExcerpt = renderFields(ev.fields);
      if (ev.excerptText !== expectedExcerpt) {
        errors.push(`Demo '${demo.code}' evidence '${ev.evidenceId}' excerptText does not match structured fields`);
      }
      const evMs = parseStrictIsoMs(ev.sourceDateISO);
      if (Number.isNaN(evMs)) {
        errors.push(`Demo '${demo.code}' evidence '${ev.evidenceId}' has invalid sourceDateISO`);
      } else if (!Number.isNaN(asOfMs) && evMs > asOfMs) {
        errors.push(`Demo '${demo.code}' evidence '${ev.evidenceId}' sourceDateISO exceeds bundle asOfAtISO`);
      }
      const expectedAlgo = ev.ownerApp === 'BizApps Sales' ? 'sales-json-v1' : 'newline-v1';
      if (ev.fingerprintAlgorithm !== expectedAlgo) {
        errors.push(`Demo '${demo.code}' evidence '${ev.evidenceId}' fingerprintAlgorithm mismatch`);
      }
      const expectedFp = computeFingerprint(expectedAlgo, ev.evidenceLocator, ev.excerptText, ev.sourceDateISO);
      if (ev.contentFingerprint !== expectedFp) {
        errors.push(`Demo '${demo.code}' evidence '${ev.evidenceId}' SHA-256 fingerprint mismatch`);
      }
      const VALID_ORIGINS = new Set(['generated', 'demo-overlay', 'synthetic-suppression-test']);
      if (!VALID_ORIGINS.has(ev.recordOrigin)) {
        errors.push(`Demo '${demo.code}' evidence '${ev.evidenceId}' has missing or invalid recordOrigin '${String(ev.recordOrigin)}'`);
      } else if (ev.recordOrigin === 'generated') {
        if (!ev.generatedDir) {
          errors.push(`Demo '${demo.code}' evidence '${ev.evidenceId}' with recordOrigin='generated' must specify generatedDir`);
        } else {
          checkGeneratedId(ev.generatedDir, ev.sourceRecordId, `Demo '${demo.code}' evidence '${ev.evidenceId}'`);
        }
      } else if (hasGeneratedTree && allGeneratedIds.has(String(ev.sourceRecordId ?? '').toLowerCase())) {
        errors.push(`Demo '${demo.code}' evidence '${ev.evidenceId}' with recordOrigin='${ev.recordOrigin}' collides with an existing generated/ UUID '${ev.sourceRecordId}'`);
      }
      if (ev.ownerApp === 'BizApps Marketing' && ev.requiresOptInConsent !== true) {
        errors.push(`Demo '${demo.code}' evidence '${ev.evidenceId}' from BizApps Marketing must set requiresOptInConsent: true`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    summary: {
      digestTypes: (bundle.digestTypes ?? []).length,
      sourceContributors: (bundle.sourceContributors ?? []).length,
      contributingApps: contributorApps.size,
      demos: (bundle.demos ?? []).length,
      totalEvidence,
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = validateMoreCheeseRecordDigests(DEFAULT_ROOT);
  if (!result.valid) {
    console.error('More Cheese Record Digests validation FAILED:');
    for (const err of result.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log('More Cheese Record Digests validation PASSED:', JSON.stringify(result.summary));
}

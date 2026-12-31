/**
 * @fileoverview Canonical International Cheese Federation (More Cheese) stacked Record Digests
 * demonstration catalog, strict bundle loader, structured-field FLS/RLS composer, exact
 * provider-aligned SHA-256 fingerprint verifier, strict ISO-8601 calendar cutoff evaluator,
 * scoped opt-in consent gate, and digest-type-aware app-uninstall isolation simulator.
 * @module @mj-biz-apps/more-cheese-server
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

/** Environment variable allowing runtime override of the ICF Record Digests demo bundle path. */
export const MORE_CHEESE_RECORD_DIGEST_FIXTURES_ENV = 'MORE_CHEESE_RECORD_DIGEST_FIXTURES_PATH';

const STRICT_ISO_DATE_RE =
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(?:Z|([+-])(\d{2}):(\d{2})))?$/;

export type RecordDigestDemoAppName =
    | 'BizApps Common'
    | 'BizApps Sales'
    | 'BizApps Contracts'
    | 'BizApps Tasks'
    | 'BizApps Issues'
    | 'BizApps Marketing';

export type FingerprintAlgorithm = 'newline-v1' | 'sales-json-v1';
export type RecordOriginKind = 'generated' | 'demo-overlay' | 'synthetic-suppression-test';
export type ScopedConsentStatus = 'OptedIn' | 'OptedOut' | 'Unknown';

export interface MoreCheeseConsentRecord {
    readonly optedOutOfOutreach: boolean;
    readonly scopedConsentStatus: ScopedConsentStatus;
    readonly consentPurpose: 'Marketing' | null;
    readonly consentMethodId: string | null;
    readonly consentRecordedAtISO: string | null;
}

export interface MoreCheeseDigestTypeSpec {
    readonly id: string;
    readonly typeKey: string;
    readonly name: string;
    readonly entityName: string;
    readonly ownerApp: RecordDigestDemoAppName;
    readonly maxCostUSD: number;
    readonly maxDurationSeconds: number;
    readonly maxDepth: number;
    readonly maxRecords: number;
    readonly identityMatchThreshold: number;
}

export interface MoreCheeseDigestSourceSpec {
    readonly id: string;
    readonly digestTypeKey: string;
    readonly sourceKey: string;
    readonly providerKey: string;
    readonly ownerApp: RecordDigestDemoAppName;
    readonly sequence: number;
    readonly trustTier: 'High' | 'Medium' | 'Low' | 'External' | 'First Person';
    readonly maxRecords: number;
    readonly maxDepth: number;
    readonly allowedFields: readonly string[];
}

export interface MoreCheeseDigestEvidenceItem {
    readonly evidenceId: string;
    readonly sourceKey: string;
    readonly ownerApp: RecordDigestDemoAppName;
    readonly recordOrigin: RecordOriginKind;
    readonly generatedDir?: string;
    readonly sourceEntityName: string;
    readonly sourceRecordId: string;
    readonly dependentRecordIds: readonly string[];
    readonly dependentApps?: readonly RecordDigestDemoAppName[];
    readonly evidenceLocator: string;
    readonly title: string;
    readonly fields: Readonly<Record<string, string | number | boolean>>;
    readonly excerptText: string;
    readonly sourceDateISO: string;
    readonly trustTier: 'High' | 'Medium' | 'Low' | 'External' | 'First Person';
    readonly identityStatus: 'Internal' | 'Confirmed' | 'User Confirmed';
    readonly confidenceScore: number;
    readonly fingerprintAlgorithm: FingerprintAlgorithm;
    readonly contentFingerprint: string;
    readonly requiresOptInConsent?: boolean;
}

export interface MoreCheeseRecordDigestDemo {
    readonly code: string;
    readonly digestTypeKey: string;
    readonly targetEntityName: string;
    readonly targetRecordId: string;
    readonly targetLabel: string;
    readonly generatedSourceDir: string;
    readonly consentRecord: MoreCheeseConsentRecord;
    readonly contributingApps: readonly RecordDigestDemoAppName[];
    readonly evidence: readonly MoreCheeseDigestEvidenceItem[];
}

export interface MoreCheeseRecordDigestDemoBundle {
    readonly schemaVersion: 1;
    readonly name: string;
    readonly description: string;
    readonly organization: string;
    readonly companyId: string;
    readonly asOfAtISO: string;
    readonly entityIds: Readonly<Record<string, string>>;
    readonly digestTypes: readonly MoreCheeseDigestTypeSpec[];
    readonly sourceContributors: readonly MoreCheeseDigestSourceSpec[];
    readonly demos: readonly MoreCheeseRecordDigestDemo[];
}

export interface StackedDigestCompositionOptions {
    readonly installedApps?: readonly RecordDigestDemoAppName[];
    readonly deniedEntityNames?: readonly string[];
    readonly deniedFieldsByEntity?: Readonly<Record<string, readonly string[]>>;
    readonly excludedRecordIds?: readonly string[];
    readonly consentOverride?: MoreCheeseConsentRecord;
    readonly knowledgeCutoffISO?: string | null;
}

export interface StackedDigestCitation {
    readonly claimNumber: number;
    readonly evidenceId: string;
    readonly sourceKey: string;
    readonly ownerApp: RecordDigestDemoAppName;
    readonly evidenceLocator: string;
    readonly contentFingerprint: string;
    readonly fingerprintAlgorithm: FingerprintAlgorithm;
    readonly trustTier: string;
    readonly renderedFields: Readonly<Record<string, string | number | boolean>>;
}

export interface StackedDigestCompositionResult {
    readonly authorized: boolean;
    readonly digestTypeAvailable: boolean;
    readonly demoCode: string;
    readonly digestTypeKey: string;
    readonly targetLabel: string;
    readonly targetRecordId: string;
    readonly activeApps: readonly RecordDigestDemoAppName[];
    readonly suppressedCount: number;
    readonly suppressedByConsent: number;
    readonly suppressedBySecurity: number;
    readonly suppressedByUninstall: number;
    readonly redactedFieldCount: number;
    readonly citations: readonly StackedDigestCitation[];
    readonly revocationDependencies: readonly { ScopeKind: string; ScopeKey: string }[];
    readonly markdown: string;
}

export const STACKED_BIZAPPS_ORDER: readonly RecordDigestDemoAppName[] = Object.freeze([
    'BizApps Common',
    'BizApps Sales',
    'BizApps Contracts',
    'BizApps Tasks',
    'BizApps Issues',
    'BizApps Marketing',
]);

function normalizeUuid(value: string): string {
    return value.trim().toLowerCase();
}

function uuidsEqual(a: string | null | undefined, b: string | null | undefined): boolean {
    if (!a || !b) {
        return false;
    }
    return normalizeUuid(a) === normalizeUuid(b);
}

/**
 * Strict calendar-validated ISO-8601 timestamp parser (rejects impossible dates such as
 * `2026-02-30` that `Date.parse()` silently rolls over into March).
 */
export function ParseStrictIsoTimestampMs(raw: string): number {
    const trimmed = raw.trim();
    const match = STRICT_ISO_DATE_RE.exec(trimmed);
    if (!match) {
        throw new Error(`Invalid ISO-8601 timestamp: '${raw}'`);
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hour = match[4] != null ? Number(match[4]) : 0;
    const minute = match[5] != null ? Number(match[5]) : 0;
    const second = match[6] != null ? Number(match[6]) : 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
        throw new Error(`Out-of-range ISO-8601 calendar component: '${raw}'`);
    }
    const checkDate = new Date(Date.UTC(year, month - 1, day));
    if (
        checkDate.getUTCFullYear() !== year ||
        checkDate.getUTCMonth() !== month - 1 ||
        checkDate.getUTCDate() !== day
    ) {
        throw new Error(`Non-existent calendar date in ISO-8601 timestamp: '${raw}'`);
    }
    const parsed = Date.parse(trimmed);
    if (Number.isNaN(parsed)) {
        throw new Error(`Unparseable ISO-8601 timestamp: '${raw}'`);
    }
    return parsed;
}

/** Renders structured projected fields deterministically into canonical excerpt text. */
export function RenderProjectedFieldsExcerpt(
    fields: Readonly<Record<string, string | number | boolean>>,
): string {
    return Object.entries(fields)
        .filter(([, v]) => v !== null && v !== undefined && String(v).trim().length > 0)
        .map(([k, v]) => `${k}: ${String(v)}`)
        .join('; ');
}

const SAFE_TITLE_KEYS: readonly string[] = [
    'DealNumber',
    'ContractNumber',
    'IssueNumber',
    'ProgramCode',
    'Task',
    'Organization',
    'Person',
    'Campaign',
    'ActivityType',
];

function buildSafeProjectedTitle(
    sourceKey: string,
    projectedFields: Readonly<Record<string, string | number | boolean>>,
): string {
    for (const key of SAFE_TITLE_KEYS) {
        const val = projectedFields[key];
        if (val != null && String(val).trim().length > 0) {
            return `${sourceKey} — ${String(val).trim()}`;
        }
    }
    return sourceKey;
}

/**
 * Computes the canonical SHA-256 content fingerprint matching each merged provider's
 * serialization contract (`sales-json-v1` for BizApps Sales; `newline-v1` for Common,
 * Contracts, Tasks, Issues, and Marketing).
 */
export function ComputeDemoEvidenceFingerprint(
    evidenceLocator: string,
    excerptText: string,
    sourceDateISO?: string | null,
    algorithm: FingerprintAlgorithm = 'newline-v1',
): string {
    if (algorithm === 'sales-json-v1') {
        const payload = JSON.stringify({
            EvidenceLocator: evidenceLocator,
            ExcerptText: excerptText,
            SourceDateISO: sourceDateISO ?? null,
        });
        return createHash('sha256').update(payload, 'utf8').digest('hex');
    }
    return createHash('sha256')
        .update(`${evidenceLocator}\n${excerptText}\n${sourceDateISO ?? ''}`, 'utf8')
        .digest('hex');
}

/** Evaluates affirmative scoped Marketing opt-in consent (fail-closed on OptedOut or Unknown). */
export function IsMarketingConsentActive(consent: MoreCheeseConsentRecord): boolean {
    return (
        consent.optedOutOfOutreach === false &&
        consent.scopedConsentStatus === 'OptedIn' &&
        consent.consentPurpose === 'Marketing' &&
        typeof consent.consentMethodId === 'string' &&
        consent.consentMethodId.trim().length > 0
    );
}

/**
 * Resolves the absolute path to `icf-record-digests-demo.json`, preferring an explicit
 * `MORE_CHEESE_RECORD_DIGEST_FIXTURES_PATH` override, then the packaged copy inside
 * `@mj-biz-apps/more-cheese-server`, then the repository `data/record-digests/` path.
 */
export function GetMoreCheeseRecordDigestFixturePath(): string {
    const envPath = process.env[MORE_CHEESE_RECORD_DIGEST_FIXTURES_ENV]?.trim();
    if (envPath && fs.existsSync(envPath)) {
        return envPath;
    }
    const candidates = [
        path.resolve(currentDir, '..', 'record-digest-fixtures', 'icf-record-digests-demo.json'),
        path.resolve(currentDir, '..', '..', '..', 'data', 'record-digests', 'icf-record-digests-demo.json'),
    ];
    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }
    throw new Error(
        `Unable to locate More Cheese Record Digests demo fixtures. Checked: ${candidates.join(', ')}`,
    );
}

/** Verifies every citation's locator, uniqueness, rendered excerpt, calendar date, and SHA-256 fingerprint. */
export function ValidateDemoCitationsGrounded(
    demo: MoreCheeseRecordDigestDemo,
    bundle?: MoreCheeseRecordDigestDemoBundle,
): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    const seenEvidenceIds = new Set<string>();
    const sourceMap = bundle
        ? new Map(bundle.sourceContributors.map((s) => [`${s.digestTypeKey}::${s.sourceKey}`, s]))
        : null;

    for (const item of demo.evidence) {
        const normEvId = item.evidenceId.trim().toLowerCase();
        if (seenEvidenceIds.has(normEvId)) {
            errors.push(`${demo.code}/${item.evidenceId}: duplicate evidenceId`);
        }
        seenEvidenceIds.add(normEvId);

        const expectedLocator = `${item.sourceEntityName}:${item.sourceRecordId}`;
        if (item.evidenceLocator !== expectedLocator) {
            errors.push(
                `${demo.code}/${item.evidenceId}: evidenceLocator '${item.evidenceLocator}' must equal '${expectedLocator}'`,
            );
        }

        const expectedExcerpt = RenderProjectedFieldsExcerpt(item.fields);
        if (item.excerptText !== expectedExcerpt) {
            errors.push(
                `${demo.code}/${item.evidenceId}: excerptText does not match structured fields rendering`,
            );
        }

        try {
            ParseStrictIsoTimestampMs(item.sourceDateISO);
        } catch (err) {
            errors.push(`${demo.code}/${item.evidenceId}: ${(err as Error).message}`);
        }

        const expectedAlgo: FingerprintAlgorithm =
            item.ownerApp === 'BizApps Sales' ? 'sales-json-v1' : 'newline-v1';
        if (item.fingerprintAlgorithm !== expectedAlgo) {
            errors.push(
                `${demo.code}/${item.evidenceId}: expected fingerprintAlgorithm '${expectedAlgo}', got '${item.fingerprintAlgorithm}'`,
            );
        }
        const expectedFp = ComputeDemoEvidenceFingerprint(
            item.evidenceLocator,
            item.excerptText,
            item.sourceDateISO,
            item.fingerprintAlgorithm,
        );
        if (item.contentFingerprint !== expectedFp) {
            errors.push(
                `${demo.code}/${item.evidenceId}: contentFingerprint mismatch (expected ${expectedFp}, got ${item.contentFingerprint})`,
            );
        }

        if (item.ownerApp === 'BizApps Marketing' && item.requiresOptInConsent !== true) {
            errors.push(`${demo.code}/${item.evidenceId}: BizApps Marketing evidence MUST set requiresOptInConsent: true`);
        }

        if (sourceMap) {
            const src = sourceMap.get(`${demo.digestTypeKey}::${item.sourceKey}`);
            if (!src) {
                errors.push(`${demo.code}/${item.evidenceId}: undeclared source '${demo.digestTypeKey}::${item.sourceKey}'`);
            } else if (src.ownerApp !== item.ownerApp) {
                errors.push(`${demo.code}/${item.evidenceId}: ownerApp '${item.ownerApp}' disagrees with contributor '${src.ownerApp}'`);
            }
        }
    }
    return { valid: errors.length === 0, errors };
}

/** Loads and strictly validates the packaged ICF Record Digests demonstration bundle. */
export function LoadMoreCheeseRecordDigestDemoBundle(
    explicitPath?: string,
): MoreCheeseRecordDigestDemoBundle {
    const filePath = explicitPath ?? GetMoreCheeseRecordDigestFixturePath();
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as MoreCheeseRecordDigestDemoBundle;
    if (
        raw.schemaVersion !== 1 ||
        !Array.isArray(raw.demos) ||
        !Array.isArray(raw.sourceContributors) ||
        !Array.isArray(raw.digestTypes)
    ) {
        throw new Error(`Invalid More Cheese Record Digests demo bundle at '${filePath}'.`);
    }
    ParseStrictIsoTimestampMs(raw.asOfAtISO);
    for (const demo of raw.demos) {
        const grounding = ValidateDemoCitationsGrounded(demo, raw);
        if (!grounding.valid) {
            throw new Error(`Demo bundle grounding error in '${demo.code}': ${grounding.errors.join('; ')}`);
        }
    }
    return raw;
}

/** Finds a demo entry by code (e.g. `RD-ORG-ALPINE-VAT`) or target record UUID. */
export function FindMoreCheeseRecordDigestDemo(
    codeOrTargetId: string,
    bundle?: MoreCheeseRecordDigestDemoBundle,
): MoreCheeseRecordDigestDemo | undefined {
    const loaded = bundle ?? LoadMoreCheeseRecordDigestDemoBundle();
    const trimmed = codeOrTargetId.trim();
    if (!trimmed) {
        return undefined;
    }
    return loaded.demos.find(
        (d) =>
            d.code.toLowerCase() === trimmed.toLowerCase() ||
            uuidsEqual(d.targetRecordId, trimmed),
    );
}

/**
 * Deterministically composes a cited Markdown Record Digest from a verified demo fixture while
 * enforcing:
 *  - Digest-type owner installation check & per-claim app dependency filtering,
 *  - Target entity authorization & multi-record exclusion checks,
 *  - Real structured-field FLS + source `allowedFields` projection BEFORE rendering prose,
 *  - Strict `asOfAtISO` + optional `knowledgeCutoffISO` temporal boundary,
 *  - Fail-closed scoped Marketing opt-in consent gating (rejecting both `OptedOut` and `Unknown`),
 *  - Canonical entity-UUID / source-key / app / conditional-consent `RevocationDependencies`.
 */
export function ComposeStackedDigestDemo(
    demo: MoreCheeseRecordDigestDemo,
    bundle: MoreCheeseRecordDigestDemoBundle,
    options?: StackedDigestCompositionOptions,
): StackedDigestCompositionResult {
    const grounding = ValidateDemoCitationsGrounded(demo, bundle);
    if (!grounding.valid) {
        throw new Error(`Cannot compose unverified demo '${demo.code}': ${grounding.errors.join('; ')}`);
    }

    const digestType = bundle.digestTypes.find((t) => t.typeKey === demo.digestTypeKey);
    if (!digestType) {
        throw new Error(`Unknown digestTypeKey '${demo.digestTypeKey}' for demo '${demo.code}'.`);
    }

    const installedSet = new Set<RecordDigestDemoAppName>(
        options?.installedApps ?? STACKED_BIZAPPS_ORDER,
    );
    const deniedEntities = new Set(
        (options?.deniedEntityNames ?? []).map((e) => e.trim().toLowerCase()),
    );
    const excludedIds = options?.excludedRecordIds ?? [];
    const asOfMs = ParseStrictIsoTimestampMs(bundle.asOfAtISO);
    const explicitCutoffMs =
        options?.knowledgeCutoffISO != null && options.knowledgeCutoffISO.trim().length > 0
            ? ParseStrictIsoTimestampMs(options.knowledgeCutoffISO)
            : null;
    const effectiveCutoffMs = explicitCutoffMs != null ? Math.min(asOfMs, explicitCutoffMs) : asOfMs;

    const digestTypeAvailable = installedSet.has(digestType.ownerApp);
    const targetAuthorized =
        !deniedEntities.has(demo.targetEntityName.trim().toLowerCase()) &&
        !excludedIds.some((id) => uuidsEqual(id, demo.targetRecordId));

    if (!digestTypeAvailable || !targetAuthorized) {
        const reason = !digestTypeAvailable
            ? `Digest Type '${digestType.typeKey}' unavailable because owner app '${digestType.ownerApp}' is not installed.`
            : 'Access denied.';
        return {
            authorized: targetAuthorized,
            digestTypeAvailable,
            demoCode: demo.code,
            digestTypeKey: demo.digestTypeKey,
            targetLabel: targetAuthorized ? demo.targetLabel : '[Redacted]',
            targetRecordId: targetAuthorized ? demo.targetRecordId : '[Redacted]',
            activeApps: [],
            suppressedCount: demo.evidence.length,
            suppressedByConsent: 0,
            suppressedBySecurity: targetAuthorized ? 0 : demo.evidence.length,
            suppressedByUninstall: digestTypeAvailable ? 0 : demo.evidence.length,
            redactedFieldCount: 0,
            citations: [],
            revocationDependencies: [],
            markdown: targetAuthorized
                ? `# ${digestType.name} — ${demo.targetLabel}\n\n> *${reason}*\n`
                : `# Access Denied\n\n> *${reason}*\n`,
        };
    }

    const sourceMap = new Map(
        bundle.sourceContributors.map((s) => [`${s.digestTypeKey}::${s.sourceKey}`, s]),
    );
    const deniedFieldLookup = new Map<string, Set<string>>();
    for (const [entityName, fields] of Object.entries(options?.deniedFieldsByEntity ?? {})) {
        deniedFieldLookup.set(
            entityName.trim().toLowerCase(),
            new Set(fields.map((f) => f.trim().toLowerCase())),
        );
    }

    // Opt-in consent for BizApps Marketing is unconditionally fail-closed (H4).
    const consent = options?.consentOverride ?? demo.consentRecord;
    const marketingAllowed = IsMarketingConsentActive(consent);

    const surviving: Array<{
        item: MoreCheeseDigestEvidenceItem;
        projectedTitle: string;
        projectedFields: Record<string, string | number | boolean>;
        projectedExcerpt: string;
        fingerprint: string;
    }> = [];
    let suppressedByUninstall = 0;
    let suppressedBySecurity = 0;
    let suppressedByConsent = 0;
    let redactedFieldCount = 0;

    for (const item of demo.evidence) {
        const allRequiredApps: RecordDigestDemoAppName[] = [
            item.ownerApp,
            ...(item.dependentApps ?? []),
        ];
        if (allRequiredApps.some((app) => !installedSet.has(app))) {
            suppressedByUninstall += 1;
            continue;
        }
        const blockedByEntity = deniedEntities.has(item.sourceEntityName.trim().toLowerCase());
        const blockedByRecord =
            excludedIds.some((id) => uuidsEqual(id, item.sourceRecordId)) ||
            item.dependentRecordIds.some((depId) => excludedIds.some((ex) => uuidsEqual(ex, depId)));
        if (blockedByEntity || blockedByRecord) {
            suppressedBySecurity += 1;
            continue;
        }
        const requiresConsent = item.ownerApp === 'BizApps Marketing' || item.requiresOptInConsent === true;
        if (requiresConsent && !marketingAllowed) {
            suppressedByConsent += 1;
            continue;
        }
        const itemMs = ParseStrictIsoTimestampMs(item.sourceDateISO);
        if (itemMs > effectiveCutoffMs) {
            suppressedBySecurity += 1;
            continue;
        }

        // Apply strict source allowedFields + caller FLS deniedFieldsByEntity projection BEFORE prose & title (H3)!
        const srcSpec = sourceMap.get(`${demo.digestTypeKey}::${item.sourceKey}`);
        const allowSet = srcSpec
            ? new Set(srcSpec.allowedFields.map((f) => f.trim().toLowerCase()))
            : null;
        const deniedFields = deniedFieldLookup.get(item.sourceEntityName.trim().toLowerCase());

        const projectedFields: Record<string, string | number | boolean> = {};
        let itemHadRedaction = false;
        for (const [k, v] of Object.entries(item.fields)) {
            const lk = k.trim().toLowerCase();
            if ((allowSet && !allowSet.has(lk)) || deniedFields?.has(lk)) {
                redactedFieldCount += 1;
                itemHadRedaction = true;
                continue;
            }
            projectedFields[k] = v;
        }

        const projectedExcerpt = RenderProjectedFieldsExcerpt(projectedFields);
        if (!projectedExcerpt) {
            suppressedBySecurity += 1;
            continue;
        }
        // Whenever ANY FLS denial applies to this entity (or any field was redacted), derive heading
        // strictly from surviving projected identifier fields so denied columns (e.g. Deals.Name)
        // can NEVER leak through static titles (H3).
        const entityHasFlsRestriction = Boolean(deniedFields && deniedFields.size > 0);
        const projectedTitle = itemHadRedaction || entityHasFlsRestriction
            ? buildSafeProjectedTitle(item.sourceKey, projectedFields)
            : item.title;
        const fingerprint =
            projectedExcerpt === item.excerptText
                ? item.contentFingerprint
                : ComputeDemoEvidenceFingerprint(
                      item.evidenceLocator,
                      projectedExcerpt,
                      item.sourceDateISO,
                      item.fingerprintAlgorithm,
                  );

        surviving.push({ item, projectedTitle, projectedFields, projectedExcerpt, fingerprint });
    }

    const activeApps = STACKED_BIZAPPS_ORDER.filter((app) =>
        surviving.some((s) => s.item.ownerApp === app),
    );
    const citations: StackedDigestCitation[] = surviving.map((entry, idx) => ({
        claimNumber: idx + 1,
        evidenceId: entry.item.evidenceId,
        sourceKey: entry.item.sourceKey,
        ownerApp: entry.item.ownerApp,
        evidenceLocator: entry.item.evidenceLocator,
        contentFingerprint: entry.fingerprint,
        fingerprintAlgorithm: entry.item.fingerprintAlgorithm,
        trustTier: entry.item.trustTier,
        renderedFields: entry.projectedFields,
    }));

    // Canonical RevocationDependencies matching MJ core & merged BizApps providers (M3)
    const targetEntityId = bundle.entityIds[demo.targetEntityName] ?? demo.targetEntityName;
    const revocationDependencies: Array<{ ScopeKind: string; ScopeKey: string }> = [];
    const seenDeps = new Set<string>();
    const addDep = (ScopeKind: string, ScopeKey: string): void => {
        const key = `${ScopeKind}:${ScopeKey.trim().toLowerCase()}`;
        if (!seenDeps.has(key)) {
            seenDeps.add(key);
            revocationDependencies.push({ ScopeKind, ScopeKey });
        }
    };

    addDep('Entity', targetEntityId);
    addDep('App', digestType.ownerApp);
    addDep('Subject', `${targetEntityId}:${demo.targetRecordId}`);

    const applicableSources = bundle.sourceContributors.filter(
        (s) => s.digestTypeKey === demo.digestTypeKey && installedSet.has(s.ownerApp),
    );
    const hasMarketingSource = applicableSources.some((s) => s.ownerApp === 'BizApps Marketing');
    if (hasMarketingSource) {
        addDep('Consent', `${targetEntityId}:${demo.targetRecordId}`);
    }
    for (const entry of surviving) {
        addDep('App', entry.item.ownerApp);
        addDep('Source', entry.item.sourceKey);
        const srcEntityId = bundle.entityIds[entry.item.sourceEntityName] ?? entry.item.sourceEntityName;
        addDep('Entity', srcEntityId);
    }

    const asOfDate = new Date(effectiveCutoffMs).toISOString().slice(0, 10);
    const lines: string[] = [
        `# ${digestType.name} — ${demo.targetLabel}`,
        '',
        `*As of ${asOfDate} · ${activeApps.length} contributing app(s) · ${surviving.length} verified citation(s)*`,
        '',
    ];

    if (surviving.length === 0) {
        lines.push('> *No authorized evidence items matched the active app stack and security profile.*', '');
    } else {
        for (const app of activeApps) {
            const appEntries = surviving.filter((s) => s.item.ownerApp === app);
            lines.push(`## ${app}`, '');
            for (const entry of appEntries) {
                const citNum =
                    citations.find((c) => c.evidenceId === entry.item.evidenceId)?.claimNumber ?? 0;
                lines.push(`- **${entry.projectedTitle}**: ${entry.projectedExcerpt} [${citNum}]`);
            }
            lines.push('');
        }
        lines.push('### Citations', '');
        for (const cit of citations) {
            lines.push(
                `[${cit.claimNumber}] \`${cit.evidenceLocator}\` (${cit.ownerApp} · ${cit.sourceKey} · ${cit.trustTier} · sha256:\`${cit.contentFingerprint.slice(0, 12)}\`)`,
            );
        }
        lines.push('');
    }

    return {
        authorized: true,
        digestTypeAvailable: true,
        demoCode: demo.code,
        digestTypeKey: demo.digestTypeKey,
        targetLabel: demo.targetLabel,
        targetRecordId: demo.targetRecordId,
        activeApps,
        suppressedCount: suppressedByUninstall + suppressedBySecurity + suppressedByConsent,
        suppressedByConsent,
        suppressedBySecurity,
        suppressedByUninstall,
        redactedFieldCount,
        citations,
        revocationDependencies,
        markdown: lines.join('\n').trim() + '\n',
    };
}

/**
 * Simulates uninstalling a single OpenApp and verifies strict isolation (H6):
 *  - If the uninstalled app OWNS the Digest Type, `digestTypeAvailable` becomes `false` and `isolated` is `false`.
 *  - Otherwise, verifies that ONLY evidence owned by or dependent on `uninstalledApp` disappears,
 *    every surviving evidence ID matches the exact expected set, and the rendered Markdown omits
 *    the uninstalled app's section heading.
 */
export function SimulateAppUninstallIsolation(
    demo: MoreCheeseRecordDigestDemo,
    bundle: MoreCheeseRecordDigestDemoBundle,
    uninstalledApp: RecordDigestDemoAppName,
): {
    uninstalledApp: RecordDigestDemoAppName;
    digestTypeAvailable: boolean;
    removedCitations: number;
    remainingApps: readonly RecordDigestDemoAppName[];
    isolated: boolean;
    result: StackedDigestCompositionResult;
} {
    const digestType = bundle.digestTypes.find((t) => t.typeKey === demo.digestTypeKey);
    const baseline = ComposeStackedDigestDemo(demo, bundle, {
        installedApps: STACKED_BIZAPPS_ORDER,
    });
    const remainingInstalled = STACKED_BIZAPPS_ORDER.filter((app) => app !== uninstalledApp);
    const afterUninstall = ComposeStackedDigestDemo(demo, bundle, {
        installedApps: remainingInstalled,
    });

    if (!digestType || digestType.ownerApp === uninstalledApp) {
        return {
            uninstalledApp,
            digestTypeAvailable: false,
            removedCitations: baseline.citations.length,
            remainingApps: [],
            isolated: false,
            result: afterUninstall,
        };
    }

    const expectedSurvivingIds = baseline.citations
        .filter((c) => {
            const ev = demo.evidence.find((e) => e.evidenceId === c.evidenceId);
            if (!ev) return false;
            return ev.ownerApp !== uninstalledApp && !(ev.dependentApps ?? []).includes(uninstalledApp);
        })
        .map((c) => c.evidenceId);
    const actualSurvivingIds = afterUninstall.citations.map((c) => c.evidenceId);
    const exactIdMatch =
        actualSurvivingIds.length === expectedSurvivingIds.length &&
        actualSurvivingIds.every((id, idx) => id === expectedSurvivingIds[idx]);
    const headingRemoved = !afterUninstall.markdown.includes(`## ${uninstalledApp}\n`);
    const removedCitations = baseline.citations.length - afterUninstall.citations.length;

    return {
        uninstalledApp,
        digestTypeAvailable: true,
        removedCitations,
        remainingApps: afterUninstall.activeApps,
        isolated: afterUninstall.digestTypeAvailable && exactIdMatch && headingRemoved,
        result: afterUninstall,
    };
}

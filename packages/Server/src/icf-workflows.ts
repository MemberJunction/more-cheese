import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

/** Environment variable allowing runtime override of the ICF workflow preview fixtures file. */
export const MORE_CHEESE_WORKFLOW_FIXTURES_ENV = 'MORE_CHEESE_WORKFLOW_FIXTURES_PATH';

/** Canonical catalog metadata for the six flagship ICF Flow workflows shipped in `metadata/agents/`. */
export interface MoreCheeseWorkflowCatalogEntry {
    readonly Code: 'MC-1' | 'MC-2' | 'MC-3' | 'MC-4' | 'MC-5' | 'MC-6';
    readonly AgentID: string;
    readonly Name: string;
    readonly Category: 'ICF Sponsorship and Revenue' | 'ICF Treasury and Governance' | 'ICF Membership and Operations';
    readonly TriggerKind: 'OnDemand' | 'Schedule';
    readonly CronExpression: string | null;
    readonly ScheduledJobID: string | null;
    readonly MetadataFile: string;
}

/** Synthetic Safe Preview fixture bundle for one flagship ICF workflow. */
export interface MoreCheeseWorkflowPreviewFixture {
    readonly code: MoreCheeseWorkflowCatalogEntry['Code'];
    readonly agentId: string;
    readonly name: string;
    readonly category: MoreCheeseWorkflowCatalogEntry['Category'];
    readonly triggerKind: MoreCheeseWorkflowCatalogEntry['TriggerKind'];
    readonly cronExpression?: string;
    readonly timezone?: string;
    readonly scheduledJobId?: string;
    readonly subAgentId?: string;
    readonly crossAppSpan: ReadonlyArray<string>;
    readonly canonicalRefs: Readonly<Record<string, unknown>>;
    readonly previewInput: Readonly<Record<string, unknown>>;
    readonly stepFixtures: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}

/** Root JSON schema for `data/workflows/icf-preview-fixtures.json`. */
export interface MoreCheeseWorkflowFixturesBundle {
    readonly schemaVersion: 1;
    readonly name: string;
    readonly description: string;
    readonly organization: string;
    readonly companyId: string;
    readonly workflows: ReadonlyArray<MoreCheeseWorkflowPreviewFixture>;
}

/** Authoritative catalog of More Cheese Phase 2 flagship MJ Flow workflows (`MC-1`–`MC-6`). */
export const ICF_WORKFLOW_CATALOG: ReadonlyArray<MoreCheeseWorkflowCatalogEntry> = Object.freeze([
    {
        Code: 'MC-1',
        AgentID: 'BF6BCAF3-DAF5-424B-BE0D-4B3A59F13A0C',
        Name: 'ICF: Platinum Sponsor Renewal & Pavilion Lifecycle',
        Category: 'ICF Sponsorship and Revenue',
        TriggerKind: 'OnDemand',
        CronExpression: null,
        ScheduledJobID: null,
        MetadataFile: 'metadata/agents/.mc1-platinum-sponsor-lifecycle-workflow.json',
    },
    {
        Code: 'MC-2',
        AgentID: '6157459A-94D9-42AF-9565-4570A557118C',
        Name: 'ICF: Monthly 2x OpEx Reserve Sweep & Board Pack',
        Category: 'ICF Treasury and Governance',
        TriggerKind: 'Schedule',
        CronExpression: '0 0 6 1 * *',
        ScheduledJobID: '157BFE34-671C-485A-9109-56507FE3F898',
        MetadataFile: 'metadata/agents/.mc2-reserves-sweep-board-pack-workflow.json',
    },
    {
        Code: 'MC-3',
        AgentID: '1DD17660-8A48-41AB-9756-54C60AF6A5E0',
        Name: 'ICF: Artisan Member Accreditation & Onboarding',
        Category: 'ICF Membership and Operations',
        TriggerKind: 'OnDemand',
        CronExpression: null,
        ScheduledJobID: null,
        MetadataFile: 'metadata/agents/.mc3-member-accreditation-onboarding-workflow.json',
    },
    {
        Code: 'MC-4',
        AgentID: 'D489843A-1A90-4330-BD33-6E2E34D0896B',
        Name: 'ICF: Sponsor SOW Legal Redline & e-Signature',
        Category: 'ICF Sponsorship and Revenue',
        TriggerKind: 'OnDemand',
        CronExpression: null,
        ScheduledJobID: null,
        MetadataFile: 'metadata/agents/.mc4-sponsor-sow-redline-esign-workflow.json',
    },
    {
        Code: 'MC-5',
        AgentID: '0537275D-A9EF-4E66-B281-23387337D27B',
        Name: 'ICF: Executive Inbox Triage & VIP Escalation',
        Category: 'ICF Membership and Operations',
        TriggerKind: 'OnDemand',
        CronExpression: null,
        ScheduledJobID: null,
        MetadataFile: 'metadata/agents/.mc5-executive-inbox-vip-triage-workflow.json',
    },
    {
        Code: 'MC-6',
        AgentID: '16DA0F1B-543E-4937-BC6A-3C2E58D749B7',
        Name: 'ICF: At-Risk Member Renewal Rescue Loop',
        Category: 'ICF Membership and Operations',
        TriggerKind: 'Schedule',
        CronExpression: '0 0 13 * * 1',
        ScheduledJobID: '5F7D74A9-09B6-4C39-8289-FEC8C2F103F5',
        MetadataFile: 'metadata/agents/.mc6-at-risk-member-renewal-rescue-workflow.json',
    },
]);

/**
 * Resolves the absolute path to `icf-preview-fixtures.json`, preferring an explicit
 * `MORE_CHEESE_WORKFLOW_FIXTURES_PATH` override, then the packaged `workflow-fixtures/`
 * copy inside `@mj-biz-apps/more-cheese-server`, then the repository `data/workflows/` path.
 */
export function GetMoreCheeseWorkflowFixturePath(): string {
    const envPath = process.env[MORE_CHEESE_WORKFLOW_FIXTURES_ENV]?.trim();
    if (envPath && fs.existsSync(envPath)) {
        return path.resolve(envPath);
    }

    const candidates = [
        path.resolve(currentDir, '..', 'workflow-fixtures', 'icf-preview-fixtures.json'),
        path.resolve(currentDir, '..', '..', '..', 'data', 'workflows', 'icf-preview-fixtures.json'),
    ];
    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }

    throw new Error(
        `Unable to locate More Cheese ICF workflow preview fixtures. Checked: ${candidates.join(', ')}`
    );
}

/** Loads and validates the packaged ICF Safe Preview fixtures bundle for MC-1 through MC-6. */
export function LoadMoreCheeseWorkflowFixtures(fixturePath?: string): MoreCheeseWorkflowFixturesBundle {
    const targetPath = fixturePath ? path.resolve(fixturePath) : GetMoreCheeseWorkflowFixturePath();
    const parsed = JSON.parse(fs.readFileSync(targetPath, 'utf8')) as MoreCheeseWorkflowFixturesBundle;
    if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.workflows)) {
        throw new Error(`Invalid More Cheese workflow fixtures bundle at ${targetPath}`);
    }
    return parsed;
}

/** Looks up one ICF workflow Safe Preview fixture by code (`MC-1`..`MC-6`) or agent UUID. */
export function FindMoreCheeseWorkflowFixture(
    codeOrAgentId: string,
    bundle?: MoreCheeseWorkflowFixturesBundle
): MoreCheeseWorkflowPreviewFixture | undefined {
    const loaded = bundle ?? LoadMoreCheeseWorkflowFixtures();
    const normalized = codeOrAgentId.trim().toLowerCase();
    return loaded.workflows.find(
        (w) => w.code.toLowerCase() === normalized || w.agentId.toLowerCase() === normalized
    );
}

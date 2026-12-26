import path from 'node:path';
import {
    GetMoreCheeseInboxFixtureDir,
    MORE_CHEESE_PRESENTER_EMAIL,
} from './unified-inbox-demo.js';
import {
    appendInboxTick,
    generateInboxTickBundle,
    resolveNextInboxTick,
    sanitizeMailboxFilename,
    type CoreLocalJsonAttachment,
    type CoreLocalJsonEvent,
    type CoreLocalJsonEventAttendee,
    type CoreLocalJsonMessage,
    type CoreLocalJsonSlackMessage,
    type CoreLocalJsonSlackReaction,
    type CoreLocalJsonTeamsMessage,
    type CoreLoomInboxAppendBundle,
    type CoreLoomInboxAppendResult,
} from './loom-inbox-core.mjs';

/** Attachment metadata matching `LocalJsonStoredAttachment` in `@memberjunction/communication-engine`. */
export type MoreCheeseLocalJsonAttachment = CoreLocalJsonAttachment;

/** Stored Email message matching `LocalJsonStoredMessage` in `@memberjunction/communication-engine`. */
export type MoreCheeseLocalJsonMessage = CoreLocalJsonMessage;

/** Calendar event attendee matching `LocalJsonStoredEventAttendee`. */
export type MoreCheeseLocalJsonEventAttendee = CoreLocalJsonEventAttendee;

/** Stored Calendar event matching `LocalJsonStoredEvent`. */
export type MoreCheeseLocalJsonEvent = CoreLocalJsonEvent;

/** Slack reaction entry matching `LocalJsonSlackReaction`. */
export type MoreCheeseLocalJsonSlackReaction = CoreLocalJsonSlackReaction;

/** Stored Fake Slack message matching `LocalJsonStoredSlackMessage`. */
export type MoreCheeseLocalJsonSlackMessage = CoreLocalJsonSlackMessage;

/** Stored Fake Teams message matching `LocalJsonStoredTeamsMessage`. */
export type MoreCheeseLocalJsonTeamsMessage = CoreLocalJsonTeamsMessage;

/** Append bundle matching `LocalJsonAppendBundle` in `@memberjunction/communication-engine`. */
export type MoreCheeseLoomInboxAppendBundle = CoreLoomInboxAppendBundle;

/** Result returned by {@link AppendMoreCheeseLoomInboxTick}. */
export type MoreCheeseLoomInboxAppendResult = CoreLoomInboxAppendResult;

/** Options controlling {@link GenerateMoreCheeseLoomInboxTickBundle} and {@link AppendMoreCheeseLoomInboxTick}. */
export interface MoreCheeseLoomInboxAppendOptions {
    /** Directory containing mailbox JSON fixtures. Defaults to {@link GetMoreCheeseInboxFixtureDir}. */
    readonly FixtureDir?: string;
    /** Optional writable directory where appended `.chunks/` or `.append.ndjson` files are written. */
    readonly OutputDir?: string;
    /** Target mailbox identifier (e.g. `demo.user@morecheese.org` or `members@morecheese.org`). */
    readonly Mailbox?: string;
    /**
     * Monotonic 1-based simulation tick number.
     * Required for {@link GenerateMoreCheeseLoomInboxTickBundle}; optional for
     * {@link AppendMoreCheeseLoomInboxTick} (auto-advances via {@link ResolveNextMoreCheeseLoomInboxTick} when omitted).
     */
    readonly TickNumber?: number;
    /** Optional monthly Loom cycle (`YYYY-MM`, e.g. `2026-12`) used to derive tick & anchor timestamp. */
    readonly Cycle?: string;
    /** Base anchor ISO date/timestamp for tick 1 (subsequent ticks advance deterministically by 4 hours). */
    readonly BaseTimestampIso?: string;
    /** Append storage format matching Slice I2 (`chunk` writes `.chunks/loom-tick-NNNN.json`, `ndjson` appends `.append.ndjson`). */
    readonly Format?: 'chunk' | 'ndjson';
    /** Deterministic PRNG seed (default 42 matching More Cheese Loom seed). */
    readonly Seed?: number;
    /** Optional repository root containing `generated/` for live canonical relationship derivation. */
    readonly RepoRoot?: string;
}

/**
 * Sanitize a mailbox identifier to match `LocalJsonCommunicationProvider.SanitizeMailboxFilename`.
 */
export function SanitizeMoreCheeseMailboxFilename(mailbox: string): string {
    return sanitizeMailboxFilename(mailbox);
}

/**
 * Resolve the next monotonically increasing Loom tick number for `mailbox` inside `targetDir`
 * by inspecting existing `.chunks/loom-tick-*.json` and `.append.ndjson` records.
 */
export function ResolveNextMoreCheeseLoomInboxTick(
    targetDir?: string,
    mailbox: string = MORE_CHEESE_PRESENTER_EMAIL,
): number {
    const resolved = targetDir ? path.resolve(targetDir) : GetMoreCheeseInboxFixtureDir();
    return resolveNextInboxTick(resolved, mailbox);
}

/**
 * Deterministically generate one Loom simulation tick bundle containing fresh, causally
 * consistent Fake Email, Calendar, Slack, and Teams items referencing real More Cheese
 * heroes, staff, organizations, orders, renewals, and committees.
 *
 * Delegates directly to `loom-inbox-core.mjs` — the exact same module used by
 * `scripts/loom-append-inbox.mjs` — guaranteeing deep-equal bundles.
 */
export function GenerateMoreCheeseLoomInboxTickBundle(
    options: MoreCheeseLoomInboxAppendOptions,
): MoreCheeseLoomInboxAppendBundle {
    if (options.Cycle != null && options.TickNumber != null) {
        throw new Error(
            `Cannot specify both Cycle ('${options.Cycle}') and TickNumber (${options.TickNumber}) when calling GenerateMoreCheeseLoomInboxTickBundle.`,
        );
    }
    if (options.Cycle == null && options.TickNumber == null) {
        throw new Error('TickNumber (or Cycle) is required when calling GenerateMoreCheeseLoomInboxTickBundle.');
    }

    return generateInboxTickBundle({
        mailbox: options.Mailbox ?? MORE_CHEESE_PRESENTER_EMAIL,
        tickNumber: options.TickNumber,
        cycle: options.Cycle,
        baseTimestampIso: options.BaseTimestampIso,
        seed: options.Seed,
        repoRoot: options.RepoRoot,
    });
}

/**
 * Append a deterministic Loom simulation tick (`loom-tick-NNNN.json`) or monthly cycle
 * (`loom-cycle-YYYY-MM.json`) into `<base>.chunks/` (default) or `<base>.append.ndjson`
 * without touching or clobbering the base fixture file or any user read/triage/snooze state.
 *
 * - Monthly cycles (`Cycle: 'YYYY-MM'`) use their own disjoint filename and cycle-based IDs
 *   so ad-hoc default ticks never block or shadow a cycle append.
 * - When `TickNumber` and `Cycle` are omitted, automatically advances to the next ad-hoc tick
 *   number (`ResolveNextMoreCheeseLoomInboxTick`).
 * - Re-running an explicit `(Mailbox, TickNumber)` or `(Mailbox, Cycle)` is strictly idempotent.
 * - When running from an npm-installed package inside `node_modules/`, callers must pass a
 *   writable `OutputDir` (or stage one via `PrepareWritableMoreCheeseInboxDir`).
 */
export function AppendMoreCheeseLoomInboxTick(
    options: MoreCheeseLoomInboxAppendOptions = {},
): MoreCheeseLoomInboxAppendResult {
    const fixtureDir = options.FixtureDir ? path.resolve(options.FixtureDir) : GetMoreCheeseInboxFixtureDir();
    const targetDir = path.resolve(options.OutputDir ?? fixtureDir);

    if (isInsideReadOnlyNodeModules(targetDir)) {
        throw new Error(
            `Refusing to append Loom inbox chunks inside node_modules ('${targetDir}'). ` +
            'Stage a writable copy via PrepareWritableMoreCheeseInboxDir(targetDir) or pass OutputDir / FixtureDir.',
        );
    }

    if (options.Cycle != null && options.TickNumber != null) {
        throw new Error(
            `Cannot combine Cycle ('${options.Cycle}') with explicit TickNumber (${options.TickNumber}).`,
        );
    }

    return appendInboxTick({
        fixtureDir,
        outputDir: targetDir,
        mailbox: options.Mailbox ?? MORE_CHEESE_PRESENTER_EMAIL,
        tickNumber: options.TickNumber,
        cycle: options.Cycle,
        format: options.Format ?? 'chunk',
        baseTimestampIso: options.BaseTimestampIso,
        seed: options.Seed,
        repoRoot: options.RepoRoot,
    });
}

function isInsideReadOnlyNodeModules(dirPath: string): boolean {
    const segments = path.resolve(dirPath).split(path.sep);
    return segments.includes('node_modules');
}

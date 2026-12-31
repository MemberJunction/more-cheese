#!/usr/bin/env node
/**
 * loom-append-inbox.mjs — Idempotent Loom continuous-append tick driver for More Cheese's
 * multi-source Unified Inbox JSON fixtures (Email, Calendar, Slack, Teams).
 *
 * Why this exists. More Cheese ships a multi-month static fixture baseline under `data/inbox/`
 * (`demo.user@morecheese.org.json` and `members@morecheese.org.json`) read by MemberJunction's
 * `LocalJsonCommunicationProvider` / `LocalJsonMultiSourceInboxProvider`. During live demos and
 * continuous Loom simulation cycles (`plan-month-gemini.mjs` / `morecheese-monthly-run`), fresh
 * emails, calendar invites, Slack updates, and Teams messages must stream in without rewriting or
 * clobbering the base fixture or erasing user read/triage/snooze state.
 *
 * Delegates 100% of tick generation and disk writing to the single shared core module
 * `packages/Server/src/loom-inbox-core.mjs`, which `@mj-biz-apps/more-cheese-server` also
 * imports — ensuring zero divergence between CLI and TypeScript server helper.
 *
 * Slice I2 append-safe disk contract:
 *   - `chunk` mode (default): atomic drop-in JSON files under `<base>.chunks/loom-tick-NNNN.json`
 *   - `ndjson` mode: newline-delimited JSON appended to `<base>.append.ndjson`
 *
 * Continuous-append behavior:
 *   - Omitting `--start-tick` and `--cycle` auto-derives the next monotonic tick number from
 *     existing `.chunks/loom-tick-*.json` and `.append.ndjson`, so consecutive default runs of
 *     `npm run inbox:append` continuously append new, distinct ticks (1, 2, 3, ...).
 *   - Passing an explicit `--start-tick N` or `--cycle YYYY-MM` stays strictly idempotent:
 *     re-running the same tick skips duplicates without writing duplicate IDs.
 *
 * Usage:
 *   node scripts/loom-append-inbox.mjs --ticks 1
 *   node scripts/loom-append-inbox.mjs --cycle 2026-12
 *   node scripts/loom-append-inbox.mjs --dir /tmp/demo-inbox --mailbox demo.user@morecheese.org --ticks 2 --format chunk
 *   node scripts/loom-append-inbox.mjs --ticks 2 --format ndjson --start-tick 3 --as-of 2026-12-26T09:00:00.000Z
 *   node scripts/loom-append-inbox.mjs --ticks 1 --dry-run
 *
 * Plain Node, stdlib only (zero DB, zero network, zero npm dependencies).
 * New here; no sibling-repo port.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
    DEFAULT_BASE_TIMESTAMP_ISO,
    DEFAULT_LOOM_SEED,
    DEFAULT_PRESENTER_EMAIL,
    DEFAULT_SHARED_MEMBER_INBOX_EMAIL,
    appendInboxTick as coreAppendInboxTick,
    createDeterministicRng,
    generateInboxTickBundle as coreGenerateInboxTickBundle,
    loadMoreCheeseCatalog as coreLoadMoreCheeseCatalog,
    resolveCycleTickSpec,
    resolveNextInboxTick,
    runLoomInboxTicks as coreRunLoomInboxTicks,
    sanitizeMailboxFilename,
} from '../packages/Server/src/loom-inbox-core.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

export {
    createDeterministicRng,
    resolveCycleTickSpec,
    resolveNextInboxTick,
    sanitizeMailboxFilename,
};

/** Load canonical More Cheese heroes, staff, and organizations from `repoRoot`. */
export function loadMoreCheeseCatalog(repoRoot = DEFAULT_REPO_ROOT) {
    return coreLoadMoreCheeseCatalog(repoRoot);
}

/** Generate one deterministic multi-source Loom tick bundle covering Email, Calendar, Slack, and Teams. */
export function generateInboxTickBundle(options) {
    return coreGenerateInboxTickBundle({
        repoRoot: DEFAULT_REPO_ROOT,
        ...options,
    });
}

function toCliShape(result) {
    return {
        tickNumber: result.TickNumber,
        cycle: result.Cycle ?? null,
        mailbox: result.Mailbox,
        format: result.Format,
        filePath: result.FilePath,
        written: result.Written,
        skippedDuplicate: result.SkippedDuplicate,
        counts: result.AppendedCounts,
        bundle: result.Bundle,
    };
}

/**
 * Append a single tick bundle cleanly via Slice I2's atomic `.chunks/` or `.append.ndjson` contract.
 * Never mutates the base `<mailbox>.json` fixture file.
 */
export function appendInboxTick(options) {
    return toCliShape(
        coreAppendInboxTick({
            repoRoot: DEFAULT_REPO_ROOT,
            ...options,
        }),
    );
}

/** Run `ticks` sequential Loom ticks across one or more mailboxes. */
export function runLoomInboxTicks(options) {
    return coreRunLoomInboxTicks({
        repoRoot: DEFAULT_REPO_ROOT,
        ...options,
    }).map(toCliShape);
}

/**
 * Convenience helper invoked by Loom monthly-run cycles (`scripts/plan-month-gemini.mjs`)
 * to append the cycle's deterministic multi-source inbox tick for both demo mailboxes.
 */
export function appendInboxTickForCycle({
    cycle,
    fixtureDir = path.join(DEFAULT_REPO_ROOT, 'data', 'inbox'),
    repoRoot = DEFAULT_REPO_ROOT,
    format = 'chunk',
    dryRun = false,
}) {
    return runLoomInboxTicks({
        fixtureDir,
        repoRoot,
        cycle,
        ticks: 1,
        format,
        dryRun,
        mailboxes: [DEFAULT_PRESENTER_EMAIL, DEFAULT_SHARED_MEMBER_INBOX_EMAIL],
    });
}

export function parseCliArgs(argv) {
    const parsed = {
        fixtureDir: path.join(DEFAULT_REPO_ROOT, 'data', 'inbox'),
        outputDir: undefined,
        mailboxes: [],
        startTick: undefined,
        ticks: 1,
        cycle: undefined,
        format: 'chunk',
        baseTimestampIso: DEFAULT_BASE_TIMESTAMP_ISO,
        seed: DEFAULT_LOOM_SEED,
        dryRun: false,
        json: false,
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--dir') parsed.fixtureDir = argv[++i];
        else if (arg === '--out-dir') parsed.outputDir = argv[++i];
        else if (arg === '--mailbox') parsed.mailboxes.push(argv[++i]);
        else if (arg === '--start-tick') parsed.startTick = Number(argv[++i]);
        else if (arg === '--ticks') parsed.ticks = Number(argv[++i]);
        else if (arg === '--cycle') parsed.cycle = argv[++i];
        else if (arg === '--format') parsed.format = argv[++i];
        else if (arg === '--as-of') parsed.baseTimestampIso = argv[++i];
        else if (arg === '--seed') parsed.seed = Number(argv[++i]);
        else if (arg === '--dry-run') parsed.dryRun = true;
        else if (arg === '--json') parsed.json = true;
        else throw new Error(`Unknown argument: ${arg}`);
    }

    if (parsed.mailboxes.length === 0) {
        parsed.mailboxes = [DEFAULT_PRESENTER_EMAIL, DEFAULT_SHARED_MEMBER_INBOX_EMAIL];
    }
    return parsed;
}

function main(argv) {
    try {
        const opts = parseCliArgs(argv);
        const results = runLoomInboxTicks(opts);
        if (opts.json) {
            console.log(JSON.stringify(results, null, 2));
            return 0;
        }
        for (const r of results) {
            const status = r.skippedDuplicate ? 'SKIPPED (idempotent duplicate)' : opts.dryRun ? 'DRY-RUN' : 'APPENDED';
            const idPart = r.cycle ? `cycle=${r.cycle}` : `tick=${r.tickNumber}`;
            console.log(
                `[${status}] mailbox=${r.mailbox} ${idPart} format=${r.format} items=${r.counts.Total} (Email:${r.counts.Email}, Cal:${r.counts.Calendar}, Slack:${r.counts.Slack}, Teams:${r.counts.Teams}) -> ${r.filePath}`,
            );
        }
        return 0;
    } catch (err) {
        console.error(`loom-append-inbox error: ${err instanceof Error ? err.message : String(err)}`);
        return 2;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
    process.exitCode = main(process.argv.slice(2));
}

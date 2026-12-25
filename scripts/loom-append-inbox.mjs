#!/usr/bin/env node
/**
 * loom-append-inbox.mjs — Idempotent Loom continuous-append tick driver for More Cheese's
 * multi-source Unified Inbox JSON fixtures (Email, Calendar, Slack, Teams).
 *
 * Why this exists. More Cheese ships a multi-month static fixture baseline under `data/inbox/`
 * (`demo.user@morecheese.org.json` and `members@morecheese.org.json`) read by MemberJunction's
 * `LocalJsonCommunicationProvider` / `LocalJsonMultiSourceInboxProvider`. During live demos and
 * continuous Loom simulation cycles, fresh emails, calendar invites, Slack updates, and Teams
 * messages must stream in without rewriting or clobbering the base fixture or erasing user
 * read/triage/snooze state.
 *
 * Slice I2 defines the append-safe disk contract:
 *   - `chunk` mode (default): atomic drop-in JSON files under `<base>.chunks/loom-tick-NNNN.json`
 *   - `ndjson` mode: newline-delimited JSON appended to `<base>.append.ndjson`
 *
 * Re-running the same tick number for the same mailbox is strictly idempotent: existing tick
 * chunks/IDs are detected and skipped so zero duplicate IDs are ever produced.
 *
 * Usage:
 *   node scripts/loom-append-inbox.mjs --ticks 1
 *   node scripts/loom-append-inbox.mjs --dir /tmp/demo-inbox --mailbox demo.user@morecheese.org --ticks 2 --format chunk
 *   node scripts/loom-append-inbox.mjs --ticks 2 --format ndjson --start-tick 3 --as-of 2026-12-26T09:00:00.000Z
 *   node scripts/loom-append-inbox.mjs --ticks 1 --dry-run
 *
 * Plain Node, stdlib only (zero DB, zero network, zero npm dependencies).
 * New here; no sibling-repo port.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const DEFAULT_BASE_TIMESTAMP_ISO = '2026-12-26T09:00:00.000Z';
const DEFAULT_SEED = 42;
const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** Sanitize a mailbox identifier to match `LocalJsonCommunicationProvider.SanitizeMailboxFilename`. */
export function sanitizeMailboxFilename(mailbox) {
    const normalized = String(mailbox || '').trim().toLowerCase();
    const safe = normalized.replace(/[^a-z0-9._@+-]/g, '_').replace(/^\.+/, '');
    return `${safe || 'default'}.json`;
}

/** Deterministic FNV-1a + Mulberry32 PRNG seeded by `(seed, salt)`. */
export function createDeterministicRng(seed, salt) {
    let hash = 2166136261 ^ seed;
    for (let i = 0; i < salt.length; i++) {
        hash ^= salt.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    let state = hash >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Load canonical More Cheese heroes, staff, organizations, and spaces from `repoRoot/data/`
 * so every Loom-appended inbox record uses real T0-linkable identities.
 */
export function loadMoreCheeseCatalog(repoRoot = DEFAULT_REPO_ROOT) {
    const heroesPath = path.join(repoRoot, 'data', 'ruleset', 'heroes.json');
    const staffPath = path.join(repoRoot, 'data', 'spaces', 'staff.json');
    const orgsPath = path.join(repoRoot, 'data', 'banks', 'organizations.json');

    const rawHeroes = fs.existsSync(heroesPath)
        ? JSON.parse(fs.readFileSync(heroesPath, 'utf8')).heroes ?? []
        : [];
    const rawStaff = fs.existsSync(staffPath)
        ? JSON.parse(fs.readFileSync(staffPath, 'utf8')).staff ?? []
        : [];
    const rawOrgs = fs.existsSync(orgsPath)
        ? JSON.parse(fs.readFileSync(orgsPath, 'utf8'))
        : {};

    const orgList = [
        'Fromagerie Saint-Clair',
        ...(Array.isArray(rawOrgs.producers) ? rawOrgs.producers : []),
        ...(Array.isArray(rawOrgs.distributors) ? rawOrgs.distributors : []),
        ...(Array.isArray(rawOrgs.retailers) ? rawOrgs.retailers : []),
        ...(Array.isArray(rawOrgs.equipment_and_services) ? rawOrgs.equipment_and_services : []),
    ];

    const preferredHeroEmails = [
        { email: 'henri.dubois.000107@lakemail.example', org: 'Fromagerie Saint-Clair', topic: 'ORDER-44821 / Renewal #R-904' },
        { email: 'elena.rodriguez.000101@lakemail.example', org: 'Plumgate Farm', topic: 'World Cheese Cup 2026 Blind-Judging Rubric' },
        { email: 'marcus.chen.000102@quillpost.example', org: 'Orchardmere Cheese & Provisions', topic: 'Renewal Grace Window & CEU Transfer' },
        { email: 'danielle.okafor.000103@mailhaven.example', org: 'Speltmoor Farmstead', topic: 'Education Committee / New England Chapter Workshop' },
        { email: 'gwen.whitfield.000108@quillpost.example', org: 'Whitfield Food Safety Training', topic: 'Food Safety Committee / ICF-SPN-2026-001' },
        { email: 'sofia.marchetti.000106@homestead.example', org: "Marchetti's Salumeria & Formaggio", topic: 'CCP Certification & Education Committee' },
    ];

    const heroByEmail = new Map(
        rawHeroes
            .filter((h) => h?.businessKeys?.Email)
            .map((h) => [String(h.businessKeys.Email).toLowerCase(), h]),
    );

    const heroes = preferredHeroEmails.map((entry) => {
        const found = heroByEmail.get(entry.email);
        const firstName = found?.fixedFields?.FirstName ?? entry.email.split('.')[0];
        const lastName = found?.fixedFields?.LastName ?? '';
        const title = found?.fixedFields?.Title ?? 'ICF Member';
        return {
            name: `${firstName} ${lastName}`.trim(),
            email: entry.email,
            title,
            organization: entry.org,
            topicCode: entry.topic,
        };
    });

    const staff = rawStaff.length > 0
        ? rawStaff.map((s) => ({
              name: `${s.firstName} ${s.lastName}`.trim(),
              email: String(s.email).toLowerCase(),
              handle: String(s.email).split('@')[0].toLowerCase(),
              title: s.title ?? 'ICF Staff',
          }))
        : [
              { name: 'Marguerite Ashdown', email: 'm.ashdown@morecheese.example', handle: 'm.ashdown', title: 'Chief Executive Officer' },
              { name: 'Desmond Oyelaran', email: 'd.oyelaran@morecheese.example', handle: 'd.oyelaran', title: 'VP, Membership' },
              { name: 'Ingrid Halloway', email: 'i.halloway@morecheese.example', handle: 'i.halloway', title: 'VP, Marketing' },
              { name: 'Ruben Castellanos', email: 'r.castellanos@morecheese.example', handle: 'r.castellanos', title: 'Events Director' },
              { name: 'Wei-Lin Tsai', email: 'w.tsai@morecheese.example', handle: 'w.tsai', title: 'Membership Operations Analyst' },
              { name: 'Noor Rahimi', email: 'n.rahimi@morecheese.example', handle: 'n.rahimi', title: 'Communications Manager' },
          ];

    return { heroes, staff, organizations: orgList };
}

/**
 * Generate one deterministic multi-source Loom tick bundle covering Email, Calendar, Slack, and Teams.
 */
export function generateInboxTickBundle({
    mailbox = 'demo.user@morecheese.org',
    tickNumber,
    baseTimestampIso = DEFAULT_BASE_TIMESTAMP_ISO,
    seed = DEFAULT_SEED,
    catalog = loadMoreCheeseCatalog(),
}) {
    if (!Number.isInteger(tickNumber) || tickNumber < 1) {
        throw new Error(`tickNumber must be a positive integer >= 1, got ${tickNumber}`);
    }
    const baseMs = Date.parse(baseTimestampIso);
    if (!Number.isFinite(baseMs)) {
        throw new Error(`Invalid baseTimestampIso: ${baseTimestampIso}`);
    }

    const normalizedMailbox = String(mailbox).trim().toLowerCase();
    const isSharedMemberInbox = normalizedMailbox === 'members@morecheese.org';
    const tickTag = String(tickNumber).padStart(4, '0');
    const tickMs = baseMs + (tickNumber - 1) * FOUR_HOURS_MS;
    const tickIso = new Date(tickMs).toISOString();
    const rng = createDeterministicRng(seed, `${normalizedMailbox}:tick:${tickTag}`);

    const hero = catalog.heroes[(tickNumber - 1) % catalog.heroes.length];
    const staff = catalog.staff[Math.floor(rng() * catalog.staff.length)];
    const prefix = isSharedMemberInbox ? 'loom-mbr' : 'loom-exec';

    const slackChannelId = isSharedMemberInbox
        ? 'ch-member-inbox-triage'
        : ['ch-wcc-2026', 'ch-sponsor-deals', 'ch-member-renewals', 'ch-academy-ops'][(tickNumber - 1) % 4];
    const teamsChatId = isSharedMemberInbox
        ? 'teams-group-member-desk'
        : ['teams-1on1-ashdown', 'teams-1on1-castellanos', 'teams-group-marketing-comms'][(tickNumber - 1) % 3];

    const emailMsg = {
        ID: `${prefix}-msg-tick-${tickTag}`,
        ThreadID: `${prefix}-thread-tick-${tickTag}`,
        Folder: 'Inbox',
        Direction: 'Inbound',
        From: hero.email,
        FromName: hero.name,
        To: normalizedMailbox,
        ToRecipients: [normalizedMailbox],
        CCRecipients: [staff.email],
        BCCRecipients: [],
        Subject: isSharedMemberInbox
            ? `Member Inbox Update [Tick ${tickTag}]: ${hero.name} (${hero.organization}) — ${hero.topicCode}`
            : `World Cheese Cup 2026 Follow-Up [Tick ${tickTag}]: ${hero.organization} — ${hero.topicCode}`,
        Body:
            `Hi ${isSharedMemberInbox ? 'Member Services' : 'Demo User'},\n\n` +
            `Follow-up from ${hero.name} (${hero.title}, ${hero.organization}) regarding ${hero.topicCode} ` +
            `for World Cheese Cup 2026. Copying ${staff.name} so ORDER-44821 and Renewal #R-904 records stay synchronized.\n\n` +
            `Best regards,\n${hero.name}\n${hero.organization}`,
        HTMLBody:
            `<p>Hi ${isSharedMemberInbox ? 'Member Services' : 'Demo User'},</p>` +
            `<p>Follow-up from <strong>${hero.name}</strong> (${hero.title}, <strong>${hero.organization}</strong>) ` +
            `regarding <strong>${hero.topicCode}</strong> for <strong>World Cheese Cup 2026</strong>. ` +
            `Copying ${staff.name} so <strong>ORDER-44821</strong> and <strong>Renewal #R-904</strong> records stay synchronized.</p>` +
            `<p>Best regards,<br/>${hero.name}</p>`,
        IsRead: false,
        IsArchived: false,
        IsStarred: false,
        SnoozedUntil: null,
        InternetMessageID: `<${prefix}-tick-${tickTag}@morecheese.example>`,
        CreatedAt: tickIso,
        ReceivedAt: tickIso,
    };

    const evtStartMs = tickMs + 2 * ONE_DAY_MS;
    const evtEndMs = evtStartMs + 45 * 60 * 1000;
    const evtId = `${prefix}-evt-tick-${tickTag}`;
    const calendarEvt = {
        ID: evtId,
        SeriesID: null,
        ICalUID: `ical-${evtId}@morecheese.org`,
        Subject: `ICF Check-In [Tick ${tickTag}]: ${hero.organization} (${hero.name}) — World Cheese Cup 2026`,
        Body: `Loom-scheduled session with ${hero.name} (${hero.organization}) and ${staff.name} covering ${hero.topicCode} and ORDER-44821 / Renewal #R-904.`,
        StartTime: new Date(evtStartMs).toISOString(),
        EndTime: new Date(evtEndMs).toISOString(),
        TimeZone: 'UTC',
        IsAllDay: false,
        Location: 'Teams Meeting · ICF Bridge',
        Organizer: staff.email,
        Attendees: [
            { Email: normalizedMailbox, Name: 'Demo User', Required: true, Response: 'None' },
            { Email: hero.email, Name: hero.name, Required: true, Response: 'Accepted' },
            { Email: staff.email, Name: staff.name, Required: true, Response: 'Accepted' },
        ],
        IsCancelled: false,
        OnlineMeetingUrl: `https://meet.morecheese.example/${evtId}`,
        ShowAs: 'Busy',
        LastModified: tickIso,
        IsRead: false,
    };

    const slackMsg = {
        ID: `${prefix}-slk-tick-${tickTag}`,
        ChannelID: slackChannelId,
        ThreadTs: null,
        Ts: `${Math.floor(tickMs / 1000)}.${String(tickNumber).padStart(6, '0')}`,
        SenderEmail: staff.email,
        SenderName: staff.name,
        SenderHandle: staff.handle,
        Body: `[Tick ${tickTag}] Logged update with ${hero.name} (${hero.organization}) on ${hero.topicCode} for World Cheese Cup 2026.`,
        CreatedAt: tickIso,
        IsRead: false,
    };

    const teamsMsg = {
        ID: `${prefix}-tms-tick-${tickTag}`,
        ChatID: teamsChatId,
        ReplyToMessageID: null,
        SenderEmail: staff.email,
        SenderName: staff.name,
        Body: `[Tick ${tickTag}] Quick update: ${hero.name} at ${hero.organization} confirmed next steps on ${hero.topicCode} ahead of World Cheese Cup 2026.`,
        BodyHTML: `<p>[Tick ${tickTag}] Quick update: <strong>${hero.name}</strong> at <strong>${hero.organization}</strong> confirmed next steps on <strong>${hero.topicCode}</strong> ahead of <strong>World Cheese Cup 2026</strong>.</p>`,
        CreatedAt: tickIso,
        IsRead: false,
    };

    return {
        TickNumber: tickNumber,
        Mailbox: normalizedMailbox,
        GeneratedAt: tickIso,
        Messages: [emailMsg],
        Events: [calendarEvt],
        SlackMessages: [slackMsg],
        TeamsMessages: [teamsMsg],
    };
}

/**
 * Append a single tick bundle cleanly via Slice I2's atomic `.chunks/` or `.append.ndjson` contract.
 * Never mutates the base `<mailbox>.json` fixture file.
 */
export function appendInboxTick({
    fixtureDir,
    mailbox = 'demo.user@morecheese.org',
    tickNumber,
    format = 'chunk',
    baseTimestampIso = DEFAULT_BASE_TIMESTAMP_ISO,
    seed = DEFAULT_SEED,
    dryRun = false,
    catalog,
}) {
    const resolvedDir = path.resolve(fixtureDir);
    const normalizedMailbox = String(mailbox).trim().toLowerCase();
    const bundle = generateInboxTickBundle({
        mailbox: normalizedMailbox,
        tickNumber,
        baseTimestampIso,
        seed,
        catalog,
    });
    const mailboxFilePath = path.join(resolvedDir, sanitizeMailboxFilename(normalizedMailbox));
    const basePath = mailboxFilePath.toLowerCase().endsWith('.json')
        ? mailboxFilePath.slice(0, -5)
        : mailboxFilePath;

    const counts = {
        Email: bundle.Messages.length,
        Calendar: bundle.Events.length,
        Slack: bundle.SlackMessages.length,
        Teams: bundle.TeamsMessages.length,
        Total:
            bundle.Messages.length +
            bundle.Events.length +
            bundle.SlackMessages.length +
            bundle.TeamsMessages.length,
    };

    if (format === 'ndjson') {
        const ndjsonPath = `${basePath}.append.ndjson`;
        const exists = fs.existsSync(ndjsonPath) && fs.readFileSync(ndjsonPath, 'utf8').includes(`"${bundle.Messages[0].ID}"`);
        if (exists || dryRun) {
            return { tickNumber, mailbox: normalizedMailbox, format, filePath: ndjsonPath, written: false, skippedDuplicate: exists, counts, bundle };
        }
        fs.mkdirSync(path.dirname(ndjsonPath), { recursive: true });
        fs.appendFileSync(ndjsonPath, `${JSON.stringify(bundle)}\n`, 'utf8');
        return { tickNumber, mailbox: normalizedMailbox, format, filePath: ndjsonPath, written: true, skippedDuplicate: false, counts, bundle };
    }

    const chunksDir = `${basePath}.chunks`;
    const tickTag = String(tickNumber).padStart(4, '0');
    const chunkPath = path.join(chunksDir, `loom-tick-${tickTag}.json`);
    const exists = fs.existsSync(chunkPath);
    if (exists || dryRun) {
        return { tickNumber, mailbox: normalizedMailbox, format, filePath: chunkPath, written: false, skippedDuplicate: exists, counts, bundle };
    }

    fs.mkdirSync(chunksDir, { recursive: true });
    const tmpPath = path.join(chunksDir, `.tmp-${process.pid}-${crypto.randomUUID()}.json`);
    fs.writeFileSync(tmpPath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
    fs.renameSync(tmpPath, chunkPath);
    return { tickNumber, mailbox: normalizedMailbox, format, filePath: chunkPath, written: true, skippedDuplicate: false, counts, bundle };
}

/** Run `ticks` sequential Loom ticks across one or more mailboxes. */
export function runLoomInboxTicks({
    fixtureDir,
    mailboxes = ['demo.user@morecheese.org', 'members@morecheese.org'],
    startTick = 1,
    ticks = 1,
    format = 'chunk',
    baseTimestampIso = DEFAULT_BASE_TIMESTAMP_ISO,
    seed = DEFAULT_SEED,
    dryRun = false,
    repoRoot = DEFAULT_REPO_ROOT,
}) {
    if (!Number.isInteger(startTick) || startTick < 1) {
        throw new Error(`startTick must be a positive integer >= 1, got ${startTick}`);
    }
    if (!Number.isInteger(ticks) || ticks < 1) {
        throw new Error(`ticks must be a positive integer >= 1, got ${ticks}`);
    }
    if (format !== 'chunk' && format !== 'ndjson') {
        throw new Error(`format must be 'chunk' or 'ndjson', got ${format}`);
    }
    const catalog = loadMoreCheeseCatalog(repoRoot);
    const results = [];
    for (const mailbox of mailboxes) {
        for (let offset = 0; offset < ticks; offset++) {
            const tickNumber = startTick + offset;
            results.push(
                appendInboxTick({
                    fixtureDir,
                    mailbox,
                    tickNumber,
                    format,
                    baseTimestampIso,
                    seed,
                    dryRun,
                    catalog,
                }),
            );
        }
    }
    return results;
}

function parseCliArgs(argv) {
    const parsed = {
        fixtureDir: path.join(DEFAULT_REPO_ROOT, 'data', 'inbox'),
        mailboxes: [],
        startTick: 1,
        ticks: 1,
        format: 'chunk',
        baseTimestampIso: DEFAULT_BASE_TIMESTAMP_ISO,
        seed: DEFAULT_SEED,
        dryRun: false,
        json: false,
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--dir') parsed.fixtureDir = argv[++i];
        else if (arg === '--mailbox') parsed.mailboxes.push(argv[++i]);
        else if (arg === '--start-tick') parsed.startTick = Number(argv[++i]);
        else if (arg === '--ticks') parsed.ticks = Number(argv[++i]);
        else if (arg === '--format') parsed.format = argv[++i];
        else if (arg === '--as-of') parsed.baseTimestampIso = argv[++i];
        else if (arg === '--seed') parsed.seed = Number(argv[++i]);
        else if (arg === '--dry-run') parsed.dryRun = true;
        else if (arg === '--json') parsed.json = true;
        else throw new Error(`Unknown argument: ${arg}`);
    }

    if (parsed.mailboxes.length === 0) {
        parsed.mailboxes = ['demo.user@morecheese.org', 'members@morecheese.org'];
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
            console.log(
                `[${status}] mailbox=${r.mailbox} tick=${r.tickNumber} format=${r.format} items=${r.counts.Total} (Email:${r.counts.Email}, Cal:${r.counts.Calendar}, Slack:${r.counts.Slack}, Teams:${r.counts.Teams}) -> ${r.filePath}`,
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

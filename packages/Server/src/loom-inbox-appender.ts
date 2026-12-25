import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
    GetMoreCheeseInboxFixtureDir,
    MORE_CHEESE_PRESENTER_EMAIL,
    MORE_CHEESE_SHARED_MEMBER_INBOX_EMAIL,
} from './unified-inbox-demo.js';

/** Attachment metadata matching `LocalJsonStoredAttachment` in `@memberjunction/communication-engine`. */
export interface MoreCheeseLocalJsonAttachment {
    ID: string;
    FileName: string;
    ContentType: string;
    SizeBytes: number;
    ContentBase64?: string;
}

/** Stored Email message matching `LocalJsonStoredMessage` in `@memberjunction/communication-engine`. */
export interface MoreCheeseLocalJsonMessage {
    ID: string;
    ThreadID: string;
    Folder: string;
    Direction: 'Inbound' | 'Outbound';
    From: string;
    FromName?: string;
    To: string;
    ToRecipients: string[];
    CCRecipients: string[];
    BCCRecipients: string[];
    Subject: string;
    Body: string;
    HTMLBody?: string;
    Attachments?: MoreCheeseLocalJsonAttachment[];
    IsRead: boolean;
    IsArchived?: boolean;
    IsStarred?: boolean;
    SnoozedUntil?: string | null;
    InternetMessageID?: string;
    CreatedAt: string;
    ReceivedAt?: string;
    SentAt?: string;
}

/** Calendar event attendee matching `LocalJsonStoredEventAttendee`. */
export interface MoreCheeseLocalJsonEventAttendee {
    Email: string;
    Name?: string;
    Required: boolean;
    Response: 'None' | 'Accepted' | 'Tentative' | 'Declined';
    ResponseComment?: string;
}

/** Stored Calendar event matching `LocalJsonStoredEvent`. */
export interface MoreCheeseLocalJsonEvent {
    ID: string;
    SeriesID: string | null;
    ICalUID: string;
    Subject: string;
    Body: string;
    StartTime: string;
    EndTime: string;
    TimeZone: string;
    IsAllDay: boolean;
    Location: string | null;
    Organizer: string;
    Attendees: MoreCheeseLocalJsonEventAttendee[];
    IsCancelled: boolean;
    OnlineMeetingUrl: string | null;
    ShowAs: 'Free' | 'Tentative' | 'Busy' | 'OutOfOffice' | 'WorkingElsewhere';
    LastModified: string;
    ConflictsWithEventIDs?: string[];
    IsRead?: boolean;
    IsArchived?: boolean;
    SnoozedUntil?: string | null;
}

/** Slack reaction entry matching `LocalJsonSlackReaction`. */
export interface MoreCheeseLocalJsonSlackReaction {
    Name: string;
    Users: string[];
}

/** Stored Fake Slack message matching `LocalJsonStoredSlackMessage`. */
export interface MoreCheeseLocalJsonSlackMessage {
    ID: string;
    ChannelID: string;
    ThreadTs?: string | null;
    Ts: string;
    SenderEmail: string;
    SenderName?: string;
    SenderHandle?: string;
    Body: string;
    Reactions?: MoreCheeseLocalJsonSlackReaction[];
    CreatedAt: string;
    IsRead?: boolean;
    IsArchived?: boolean;
    SnoozedUntil?: string | null;
}

/** Stored Fake Teams message matching `LocalJsonStoredTeamsMessage`. */
export interface MoreCheeseLocalJsonTeamsMessage {
    ID: string;
    ChatID: string;
    ReplyToMessageID?: string | null;
    SenderEmail: string;
    SenderName?: string;
    Body: string;
    BodyHTML?: string;
    CreatedAt: string;
    IsRead?: boolean;
    IsArchived?: boolean;
    SnoozedUntil?: string | null;
}

/** Append bundle matching `LocalJsonAppendBundle` in `@memberjunction/communication-engine`. */
export interface MoreCheeseLoomInboxAppendBundle {
    TickNumber: number;
    Mailbox: string;
    GeneratedAt: string;
    Messages: MoreCheeseLocalJsonMessage[];
    Events: MoreCheeseLocalJsonEvent[];
    SlackMessages: MoreCheeseLocalJsonSlackMessage[];
    TeamsMessages: MoreCheeseLocalJsonTeamsMessage[];
}

/** Options controlling {@link GenerateMoreCheeseLoomInboxTickBundle} and {@link AppendMoreCheeseLoomInboxTick}. */
export interface MoreCheeseLoomInboxAppendOptions {
    /** Directory containing mailbox JSON fixtures. Defaults to {@link GetMoreCheeseInboxFixtureDir}. */
    readonly FixtureDir?: string;
    /** Target mailbox identifier (e.g. `demo.user@morecheese.org` or `members@morecheese.org`). */
    readonly Mailbox?: string;
    /** Monotonic 1-based simulation tick number. */
    readonly TickNumber: number;
    /** Base anchor ISO date/timestamp for tick 1 (subsequent ticks advance deterministically by 4 hours). */
    readonly BaseTimestampIso?: string;
    /** Append storage format matching Slice I2 (`chunk` writes `.chunks/tick-NNNN.json`, `ndjson` appends `.append.ndjson`). */
    readonly Format?: 'chunk' | 'ndjson';
    /** Deterministic PRNG seed (default 42 matching More Cheese Loom seed). */
    readonly Seed?: number;
}

/** Result returned by {@link AppendMoreCheeseLoomInboxTick}. */
export interface MoreCheeseLoomInboxAppendResult {
    readonly TickNumber: number;
    readonly Mailbox: string;
    readonly Format: 'chunk' | 'ndjson';
    readonly FilePath: string;
    readonly Written: boolean;
    readonly SkippedDuplicate: boolean;
    readonly AppendedCounts: {
        readonly Email: number;
        readonly Calendar: number;
        readonly Slack: number;
        readonly Teams: number;
        readonly Total: number;
    };
    readonly Bundle: MoreCheeseLoomInboxAppendBundle;
}

interface CanonicalHeroRef {
    readonly Name: string;
    readonly Email: string;
    readonly Title: string;
    readonly Organization: string;
    readonly TopicCode: string;
}

interface CanonicalStaffRef {
    readonly Name: string;
    readonly Email: string;
    readonly Handle: string;
    readonly Title: string;
}

const CANONICAL_HEROES: ReadonlyArray<CanonicalHeroRef> = Object.freeze([
    {
        Name: 'Henri Dubois',
        Email: 'henri.dubois.000107@lakemail.example',
        Title: 'Affineur & Owner',
        Organization: 'Fromagerie Saint-Clair',
        TopicCode: 'ORDER-44821 / Renewal #R-904',
    },
    {
        Name: 'Elena Rodriguez',
        Email: 'elena.rodriguez.000101@lakemail.example',
        Title: 'Head Cheesemaker',
        Organization: 'Plumgate Farm',
        TopicCode: 'World Cheese Cup 2026',
    },
    {
        Name: 'Marcus Chen',
        Email: 'marcus.chen.000102@quillpost.example',
        Title: 'Specialty Cheese Buyer',
        Organization: 'Orchardmere Cheese & Provisions',
        TopicCode: 'Renewal #R-904 / CEU Transfer',
    },
    {
        Name: 'Danielle Okafor',
        Email: 'danielle.okafor.000103@mailhaven.example',
        Title: 'Assistant Cheesemaker',
        Organization: 'Speltmoor Farmstead',
        TopicCode: 'Education Committee / New England Chapter',
    },
    {
        Name: 'Gwen Whitfield',
        Email: 'gwen.whitfield.000108@quillpost.example',
        Title: 'Principal',
        Organization: 'Whitfield Food Safety Training',
        TopicCode: 'Food Safety Committee / ICF-SPN-2026-001',
    },
    {
        Name: 'Sofia Marchetti',
        Email: 'sofia.marchetti.000106@homestead.example',
        Title: 'Cheesemonger',
        Organization: "Marchetti's Salumeria & Formaggio",
        TopicCode: 'CCP Certification / Education Committee',
    },
]);

const CANONICAL_STAFF: ReadonlyArray<CanonicalStaffRef> = Object.freeze([
    { Name: 'Marguerite Ashdown', Email: 'm.ashdown@morecheese.example', Handle: 'm.ashdown', Title: 'Chief Executive Officer' },
    { Name: 'Desmond Oyelaran', Email: 'd.oyelaran@morecheese.example', Handle: 'd.oyelaran', Title: 'VP, Membership' },
    { Name: 'Ingrid Halloway', Email: 'i.halloway@morecheese.example', Handle: 'i.halloway', Title: 'VP, Marketing' },
    { Name: 'Ruben Castellanos', Email: 'r.castellanos@morecheese.example', Handle: 'r.castellanos', Title: 'Events Director' },
    { Name: 'Wei-Lin Tsai', Email: 'w.tsai@morecheese.example', Handle: 'w.tsai', Title: 'Membership Operations Analyst' },
    { Name: 'Noor Rahimi', Email: 'n.rahimi@morecheese.example', Handle: 'n.rahimi', Title: 'Communications Manager' },
]);

const DEFAULT_BASE_TIMESTAMP_ISO = '2026-12-26T09:00:00.000Z';
const DEFAULT_LOOM_SEED = 42;
const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Sanitize a mailbox identifier to match `LocalJsonCommunicationProvider.SanitizeMailboxFilename`.
 */
export function SanitizeMoreCheeseMailboxFilename(mailbox: string): string {
    const normalized = mailbox.trim().toLowerCase();
    const safe = normalized.replace(/[^a-z0-9._@+-]/g, '_').replace(/^\.+/, '');
    return `${safe || 'default'}.json`;
}

/**
 * Deterministically generate one Loom simulation tick bundle containing fresh, causally
 * consistent Fake Email, Calendar, Slack, and Teams items referencing real More Cheese
 * heroes, staff, organizations, orders, renewals, and committees.
 */
export function GenerateMoreCheeseLoomInboxTickBundle(
    options: MoreCheeseLoomInboxAppendOptions,
): MoreCheeseLoomInboxAppendBundle {
    if (!Number.isInteger(options.TickNumber) || options.TickNumber < 1) {
        throw new Error(`TickNumber must be a positive integer >= 1, received ${options.TickNumber}.`);
    }

    const mailbox = (options.Mailbox?.trim() || MORE_CHEESE_PRESENTER_EMAIL).toLowerCase();
    const isSharedMemberInbox = mailbox === MORE_CHEESE_SHARED_MEMBER_INBOX_EMAIL;
    const seed = options.Seed ?? DEFAULT_LOOM_SEED;
    const baseMs = Date.parse(options.BaseTimestampIso ?? DEFAULT_BASE_TIMESTAMP_ISO);
    if (!Number.isFinite(baseMs)) {
        throw new Error(`Invalid BaseTimestampIso '${options.BaseTimestampIso ?? ''}'.`);
    }

    const tickMs = baseMs + (options.TickNumber - 1) * FOUR_HOURS_MS;
    const tickIso = new Date(tickMs).toISOString();
    const tickTag = String(options.TickNumber).padStart(4, '0');
    const rng = createDeterministicRng(seed, `${mailbox}:tick:${tickTag}`);

    const hero = CANONICAL_HEROES[(options.TickNumber - 1) % CANONICAL_HEROES.length];
    const staff = CANONICAL_STAFF[Math.floor(rng() * CANONICAL_STAFF.length)];
    const slackChannelId = resolveSlackChannelForTick(isSharedMemberInbox, options.TickNumber);
    const teamsChatId = resolveTeamsChatForTick(isSharedMemberInbox, options.TickNumber);
    const mailPrefix = isSharedMemberInbox ? 'loom-mbr' : 'loom-exec';

    const emailMessage = buildTickEmailMessage({
        mailPrefix,
        tickTag,
        tickIso,
        mailbox,
        hero,
        staff,
        isSharedMemberInbox,
    });

    const calendarEvent = buildTickCalendarEvent({
        mailPrefix,
        tickTag,
        tickMs,
        tickIso,
        mailbox,
        hero,
        staff,
    });

    const slackMessage = buildTickSlackMessage({
        mailPrefix,
        tickTag,
        tickMs,
        tickIso,
        channelId: slackChannelId,
        hero,
        staff,
    });

    const teamsMessage = buildTickTeamsMessage({
        mailPrefix,
        tickTag,
        tickIso,
        chatId: teamsChatId,
        hero,
        staff,
    });

    return {
        TickNumber: options.TickNumber,
        Mailbox: mailbox,
        GeneratedAt: tickIso,
        Messages: [emailMessage],
        Events: [calendarEvent],
        SlackMessages: [slackMessage],
        TeamsMessages: [teamsMessage],
    };
}

/**
 * Append a deterministic Loom simulation tick into `<base>.chunks/tick-NNNN.json` (default)
 * or `<base>.append.ndjson` without touching or clobbering the base fixture file or any
 * user read/triage/snooze state.
 *
 * Re-running the same `(Mailbox, TickNumber)` is strictly idempotent and never creates
 * duplicate IDs or duplicate chunk files.
 */
export function AppendMoreCheeseLoomInboxTick(
    options: MoreCheeseLoomInboxAppendOptions,
): MoreCheeseLoomInboxAppendResult {
    const fixtureDir = GetMoreCheeseInboxFixtureDir(options.FixtureDir);
    const mailbox = (options.Mailbox?.trim() || MORE_CHEESE_PRESENTER_EMAIL).toLowerCase();
    const format = options.Format ?? 'chunk';
    const bundle = GenerateMoreCheeseLoomInboxTickBundle({ ...options, Mailbox: mailbox });
    const mailboxFilePath = path.join(fixtureDir, SanitizeMoreCheeseMailboxFilename(mailbox));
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
        const alreadyPresent = hasExistingNdjsonTick(ndjsonPath, bundle.Messages[0].ID);
        if (alreadyPresent) {
            return {
                TickNumber: options.TickNumber,
                Mailbox: mailbox,
                Format: format,
                FilePath: ndjsonPath,
                Written: false,
                SkippedDuplicate: true,
                AppendedCounts: counts,
                Bundle: bundle,
            };
        }
        fs.mkdirSync(path.dirname(ndjsonPath), { recursive: true });
        fs.appendFileSync(ndjsonPath, `${JSON.stringify(bundle)}\n`, 'utf8');
        return {
            TickNumber: options.TickNumber,
            Mailbox: mailbox,
            Format: format,
            FilePath: ndjsonPath,
            Written: true,
            SkippedDuplicate: false,
            AppendedCounts: counts,
            Bundle: bundle,
        };
    }

    const chunksDir = `${basePath}.chunks`;
    const tickTag = String(options.TickNumber).padStart(4, '0');
    const chunkPath = path.join(chunksDir, `loom-tick-${tickTag}.json`);
    if (fs.existsSync(chunkPath)) {
        return {
            TickNumber: options.TickNumber,
            Mailbox: mailbox,
            Format: format,
            FilePath: chunkPath,
            Written: false,
            SkippedDuplicate: true,
            AppendedCounts: counts,
            Bundle: bundle,
        };
    }

    writeJsonAtomically(chunkPath, bundle);
    return {
        TickNumber: options.TickNumber,
        Mailbox: mailbox,
        Format: format,
        FilePath: chunkPath,
        Written: true,
        SkippedDuplicate: false,
        AppendedCounts: counts,
        Bundle: bundle,
    };
}

function buildTickEmailMessage(params: {
    mailPrefix: string;
    tickTag: string;
    tickIso: string;
    mailbox: string;
    hero: CanonicalHeroRef;
    staff: CanonicalStaffRef;
    isSharedMemberInbox: boolean;
}): MoreCheeseLocalJsonMessage {
    const subject = params.isSharedMemberInbox
        ? `Member Inbox Update [Tick ${params.tickTag}]: ${params.hero.Name} (${params.hero.Organization}) — ${params.hero.TopicCode}`
        : `World Cheese Cup 2026 Follow-Up [Tick ${params.tickTag}]: ${params.hero.Organization} — ${params.hero.TopicCode}`;

    const body =
        `Hi ${params.isSharedMemberInbox ? 'Member Services' : 'Demo User'},\n\n` +
        `Quick follow-up from ${params.hero.Name} (${params.hero.Title}, ${params.hero.Organization}) regarding ` +
        `${params.hero.TopicCode} ahead of World Cheese Cup 2026. Copying ${params.staff.Name} so our ` +
        `ORDER-44821 / Renewal #R-904 records and committee roster stay aligned.\n\n` +
        `Best regards,\n${params.hero.Name}\n${params.hero.Organization}`;

    const htmlBody =
        `<p>Hi ${params.isSharedMemberInbox ? 'Member Services' : 'Demo User'},</p>` +
        `<p>Quick follow-up from <strong>${params.hero.Name}</strong> (${params.hero.Title}, ` +
        `<strong>${params.hero.Organization}</strong>) regarding <strong>${params.hero.TopicCode}</strong> ` +
        `ahead of <strong>World Cheese Cup 2026</strong>. Copying ${params.staff.Name} so our ` +
        `<strong>ORDER-44821</strong> / <strong>Renewal #R-904</strong> records and committee roster stay aligned.</p>` +
        `<p>Best regards,<br/>${params.hero.Name}</p>`;

    return {
        ID: `${params.mailPrefix}-msg-tick-${params.tickTag}`,
        ThreadID: `${params.mailPrefix}-thread-tick-${params.tickTag}`,
        Folder: 'Inbox',
        Direction: 'Inbound',
        From: params.hero.Email,
        FromName: params.hero.Name,
        To: params.mailbox,
        ToRecipients: [params.mailbox],
        CCRecipients: [params.staff.Email],
        BCCRecipients: [],
        Subject: subject,
        Body: body,
        HTMLBody: htmlBody,
        IsRead: false,
        IsArchived: false,
        IsStarred: false,
        SnoozedUntil: null,
        InternetMessageID: `<${params.mailPrefix}-tick-${params.tickTag}@morecheese.example>`,
        CreatedAt: params.tickIso,
        ReceivedAt: params.tickIso,
    };
}

function buildTickCalendarEvent(params: {
    mailPrefix: string;
    tickTag: string;
    tickMs: number;
    tickIso: string;
    mailbox: string;
    hero: CanonicalHeroRef;
    staff: CanonicalStaffRef;
}): MoreCheeseLocalJsonEvent {
    const startMs = params.tickMs + 2 * ONE_DAY_MS;
    const endMs = startMs + 45 * 60 * 1000;
    const id = `${params.mailPrefix}-evt-tick-${params.tickTag}`;

    return {
        ID: id,
        SeriesID: null,
        ICalUID: `ical-${id}@morecheese.org`,
        Subject: `ICF Check-In [Tick ${params.tickTag}]: ${params.hero.Organization} (${params.hero.Name}) — World Cheese Cup 2026`,
        Body: `Loom-scheduled follow-up with ${params.hero.Name} (${params.hero.Organization}) and ${params.staff.Name} covering ${params.hero.TopicCode} and ORDER-44821 / Renewal #R-904 milestones.`,
        StartTime: new Date(startMs).toISOString(),
        EndTime: new Date(endMs).toISOString(),
        TimeZone: 'UTC',
        IsAllDay: false,
        Location: 'Teams Meeting · ICF Bridge',
        Organizer: params.staff.Email,
        Attendees: [
            { Email: params.mailbox, Name: 'Demo User', Required: true, Response: 'None' },
            { Email: params.hero.Email, Name: params.hero.Name, Required: true, Response: 'Accepted' },
            { Email: params.staff.Email, Name: params.staff.Name, Required: true, Response: 'Accepted' },
        ],
        IsCancelled: false,
        OnlineMeetingUrl: `https://meet.morecheese.example/${id}`,
        ShowAs: 'Busy',
        LastModified: params.tickIso,
        IsRead: false,
    };
}

function buildTickSlackMessage(params: {
    mailPrefix: string;
    tickTag: string;
    tickMs: number;
    tickIso: string;
    channelId: string;
    hero: CanonicalHeroRef;
    staff: CanonicalStaffRef;
}): MoreCheeseLocalJsonSlackMessage {
    const epochSeconds = Math.floor(params.tickMs / 1000);
    const frac = String(Number(params.tickTag)).padStart(6, '0');
    return {
        ID: `${params.mailPrefix}-slk-tick-${params.tickTag}`,
        ChannelID: params.channelId,
        ThreadTs: null,
        Ts: `${epochSeconds}.${frac}`,
        SenderEmail: params.staff.Email,
        SenderName: params.staff.Name,
        SenderHandle: params.staff.Handle,
        Body: `[Tick ${params.tickTag}] Synced update with ${params.hero.Name} (${params.hero.Organization}) on ${params.hero.TopicCode} for World Cheese Cup 2026.`,
        CreatedAt: params.tickIso,
        IsRead: false,
    };
}

function buildTickTeamsMessage(params: {
    mailPrefix: string;
    tickTag: string;
    tickIso: string;
    chatId: string;
    hero: CanonicalHeroRef;
    staff: CanonicalStaffRef;
}): MoreCheeseLocalJsonTeamsMessage {
    const body = `[Tick ${params.tickTag}] Quick note: ${params.hero.Name} at ${params.hero.Organization} confirmed next steps on ${params.hero.TopicCode} ahead of World Cheese Cup 2026.`;
    return {
        ID: `${params.mailPrefix}-tms-tick-${params.tickTag}`,
        ChatID: params.chatId,
        ReplyToMessageID: null,
        SenderEmail: params.staff.Email,
        SenderName: params.staff.Name,
        Body: body,
        BodyHTML: `<p>[Tick ${params.tickTag}] Quick note: <strong>${params.hero.Name}</strong> at <strong>${params.hero.Organization}</strong> confirmed next steps on <strong>${params.hero.TopicCode}</strong> ahead of <strong>World Cheese Cup 2026</strong>.</p>`,
        CreatedAt: params.tickIso,
        IsRead: false,
    };
}

function resolveSlackChannelForTick(isSharedMemberInbox: boolean, tickNumber: number): string {
    if (isSharedMemberInbox) {
        return 'ch-member-inbox-triage';
    }
    const channels = ['ch-wcc-2026', 'ch-sponsor-deals', 'ch-member-renewals', 'ch-academy-ops'];
    return channels[(tickNumber - 1) % channels.length];
}

function resolveTeamsChatForTick(isSharedMemberInbox: boolean, tickNumber: number): string {
    if (isSharedMemberInbox) {
        return 'teams-group-member-desk';
    }
    const chats = ['teams-1on1-ashdown', 'teams-1on1-castellanos', 'teams-group-marketing-comms'];
    return chats[(tickNumber - 1) % chats.length];
}

function hasExistingNdjsonTick(ndjsonPath: string, firstMessageId: string): boolean {
    if (!fs.existsSync(ndjsonPath)) {
        return false;
    }
    const content = fs.readFileSync(ndjsonPath, 'utf8');
    return content.includes(`"${firstMessageId}"`);
}

function writeJsonAtomically(filePath: string, payload: unknown): void {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = path.join(dir, `.tmp-${process.pid}-${crypto.randomUUID()}.json`);
    fs.writeFileSync(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    fs.renameSync(tmpPath, filePath);
}

function createDeterministicRng(seed: number, salt: string): () => number {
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

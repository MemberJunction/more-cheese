/**
 * loom-inbox-core.mjs — Single canonical pure-ESM implementation of More Cheese's
 * idempotent Loom Unified Inbox tick generator and append-safe chunk/NDJSON writer.
 *
 * Shared directly by BOTH:
 *   - `@mj-biz-apps/more-cheese-server` (`packages/Server/src/loom-inbox-appender.ts`)
 *   - `scripts/loom-append-inbox.mjs` (zero-dependency CLI & monthly-run integration)
 *
 * Plain Node ESM, stdlib only (no DB, no network, no npm dependencies).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_PRESENTER_EMAIL = 'demo.user@morecheese.org';
export const DEFAULT_SHARED_MEMBER_INBOX_EMAIL = 'members@morecheese.org';
export const DEFAULT_BASE_TIMESTAMP_ISO = '2026-12-26T09:00:00.000Z';
export const DEFAULT_LOOM_SEED = 42;
export const BASELINE_INBOX_CYCLE = '2026-12';

const BASELINE_CYCLE_MONTHS = 2026 * 12 + 12; // 2026-12 => cycleIndex 1
const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Canonical fallback hero metadata matching `generated/people`, `generated/relationships`,
 * `generated/organizations`, and `generated/orders`. Used when `generated/` is absent
 * (e.g. inside a standalone npm-installed `@mj-biz-apps/more-cheese-server` package).
 * When a repository checkout with `generated/` is present, `loadMoreCheeseCatalog()`
 * dynamically derives each hero's active organization(s) and orders directly from `generated/`.
 */
const CANONICAL_HERO_PROFILES = Object.freeze([
    Object.freeze({
        email: 'henri.dubois.000107@lakemail.example',
        name: 'Henri Dubois',
        title: 'Affineur & Owner',
        memberNumber: 'ICF-000107',
        preferredOrganization: 'Fromagerie Saint-Clair',
        activeOrganizations: Object.freeze(['Fromagerie Saint-Rémille', 'Fromagerie Saint-Clair']),
        formerOrganization: null,
        referenceCodes: Object.freeze(['ORDER-44821', 'Renewal #R-904']),
        topicLabel: 'Keynote Pavilion Amendment (ORDER-44821 & Renewal #R-904)',
        committeeOrChapter: 'France Chapter',
        eventOrProgram: 'World Cheese Cup 2026',
    }),
    Object.freeze({
        email: 'elena.rodriguez.000101@lakemail.example',
        name: 'Elena Rodriguez',
        title: 'Head Cheesemaker',
        memberNumber: 'ICF-000101',
        preferredOrganization: 'Crowfeather Creamery',
        activeOrganizations: Object.freeze(['Crowfeather Creamery']),
        formerOrganization: null,
        referenceCodes: Object.freeze(['ORD-E-REG-ICF-000101-EVT-2026-CONF']),
        topicLabel: 'World Cheese Cup 2026 Blind-Judging Rubric',
        committeeOrChapter: 'Standards Committee',
        eventOrProgram: 'World Cheese Cup 2026',
    }),
    Object.freeze({
        email: 'marcus.chen.000102@quillpost.example',
        name: 'Marcus Chen',
        title: 'Specialty Cheese Buyer',
        memberNumber: 'ICF-000102',
        preferredOrganization: "Mongers' Row",
        activeOrganizations: Object.freeze(["Mongers' Row"]),
        formerOrganization: null,
        referenceCodes: Object.freeze(['ORD-R-ICF-000102']),
        topicLabel: 'Renewal Grace Window & CEU Credit Transfer (ORD-R-ICF-000102)',
        committeeOrChapter: 'Pricing & Margin for Specialty Cheese (Clover cohort)',
        eventOrProgram: 'World Cheese Cup 2026',
    }),
    Object.freeze({
        email: 'danielle.okafor.000103@mailhaven.example',
        name: 'Danielle Okafor',
        title: 'Assistant Cheesemaker',
        memberNumber: 'ICF-000103',
        preferredOrganization: null,
        activeOrganizations: Object.freeze([]),
        formerOrganization: 'Mistlebrook Dairy',
        referenceCodes: Object.freeze(['ORD-D-ICF-000103-P2']),
        topicLabel: 'Education Committee Hardship Waiver & New England Chapter Workshop',
        committeeOrChapter: 'Education Committee / New England Chapter',
        eventOrProgram: 'Cave Management (Curd cohort)',
    }),
    Object.freeze({
        email: 'gwen.whitfield.000108@quillpost.example',
        name: 'Gwen Whitfield',
        title: 'Principal',
        memberNumber: 'ICF-000108',
        preferredOrganization: 'Whitfield Food Safety Training',
        activeOrganizations: Object.freeze(['Whitfield Food Safety Training']),
        formerOrganization: null,
        referenceCodes: Object.freeze(['ICF-SPN-2026-007', 'ORD-D-ICF-000108-P13']),
        topicLabel: 'Food Safety Committee FSMA Traceability Series (ICF-SPN-2026-007)',
        committeeOrChapter: 'Food Safety Committee',
        eventOrProgram: 'World Cheese Cup 2026',
    }),
    Object.freeze({
        email: 'sofia.marchetti.000106@homestead.example',
        name: 'Sofia Marchetti',
        title: 'Cheesemonger',
        memberNumber: 'ICF-000106',
        preferredOrganization: "Marchetti's Salumeria & Formaggio",
        activeOrganizations: Object.freeze(["Marchetti's Salumeria & Formaggio"]),
        formerOrganization: null,
        referenceCodes: Object.freeze(['ORD-C-ICF-000106:CERT-CCP']),
        topicLabel: 'Certified Cheese Professional (CCP) Exam Cohort (ORD-C-ICF-000106:CERT-CCP)',
        committeeOrChapter: 'Education Committee',
        eventOrProgram: 'World Cheese Cup 2026',
    }),
]);

const CANONICAL_STAFF_FALLBACK = Object.freeze([
    Object.freeze({ name: 'Marguerite Ashdown', email: 'm.ashdown@morecheese.example', handle: 'm.ashdown', title: 'Chief Executive Officer' }),
    Object.freeze({ name: 'Desmond Oyelaran', email: 'd.oyelaran@morecheese.example', handle: 'd.oyelaran', title: 'VP, Membership' }),
    Object.freeze({ name: 'Ingrid Halloway', email: 'i.halloway@morecheese.example', handle: 'i.halloway', title: 'VP, Marketing' }),
    Object.freeze({ name: 'Ruben Castellanos', email: 'r.castellanos@morecheese.example', handle: 'r.castellanos', title: 'Events Director' }),
    Object.freeze({ name: 'Wei-Lin Tsai', email: 'w.tsai@morecheese.example', handle: 'w.tsai', title: 'Membership Operations Analyst' }),
    Object.freeze({ name: 'Noor Rahimi', email: 'n.rahimi@morecheese.example', handle: 'n.rahimi', title: 'Communications Manager' }),
]);

/** Sanitize a mailbox identifier to match `LocalJsonCommunicationProvider.SanitizeMailboxFilename`. */
export function sanitizeMailboxFilename(mailbox) {
    const normalized = String(mailbox ?? '').trim().toLowerCase();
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

function readJsonArrayIfExists(filePath) {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
}

/**
 * Load canonical More Cheese hero employment relationships, organizations, and staff from
 * `repoRoot/generated/` + `repoRoot/data/` when present, falling back cleanly to the matching
 * canonical snapshot when running from an npm-installed package without `generated/`.
 */
export function loadMoreCheeseCatalog(repoRoot) {
    const peoplePath = repoRoot ? path.join(repoRoot, 'generated', 'people', '.people.json') : null;
    const orgsPath = repoRoot ? path.join(repoRoot, 'generated', 'organizations', '.organizations.json') : null;
    const relsPath = repoRoot ? path.join(repoRoot, 'generated', 'relationships', '.relationships.json') : null;
    const staffPath = repoRoot ? path.join(repoRoot, 'data', 'spaces', 'staff.json') : null;

    const peopleRows = peoplePath ? readJsonArrayIfExists(peoplePath) : [];
    const orgRows = orgsPath ? readJsonArrayIfExists(orgsPath) : [];
    const relRows = relsPath ? readJsonArrayIfExists(relsPath) : [];

    const personByEmail = new Map(
        peopleRows
            .filter((p) => p?.fields?.Email && p?.primaryKey?.ID)
            .map((p) => [String(p.fields.Email).toLowerCase(), p]),
    );
    const orgNameById = new Map(
        orgRows
            .filter((o) => o?.primaryKey?.ID && o?.fields?.Name)
            .map((o) => [String(o.primaryKey.ID).toUpperCase(), String(o.fields.Name)]),
    );

    const heroes = CANONICAL_HERO_PROFILES.map((profile) => {
        const person = personByEmail.get(profile.email);
        if (!person || relRows.length === 0 || orgNameById.size === 0) {
            return {
                name: profile.name,
                email: profile.email,
                title: profile.title,
                memberNumber: profile.memberNumber,
                organization: profile.preferredOrganization,
                activeOrganizations: [...profile.activeOrganizations],
                formerOrganization: profile.formerOrganization,
                referenceCodes: [...profile.referenceCodes],
                topicLabel: profile.topicLabel,
                committeeOrChapter: profile.committeeOrChapter,
                eventOrProgram: profile.eventOrProgram,
            };
        }

        const pid = String(person.primaryKey.ID).toUpperCase();
        const empRels = relRows.filter(
            (r) => String(r?.fields?.FromPersonID ?? '').toUpperCase() === pid && r?.fields?.ToOrganizationID,
        );
        const activeOrgs = [];
        let formerOrg = null;
        for (const r of empRels) {
            const orgName = orgNameById.get(String(r.fields.ToOrganizationID).toUpperCase());
            if (!orgName) continue;
            const isEnded = String(r.fields.Status ?? '').toLowerCase() === 'ended' || Boolean(r.fields.EndDate);
            if (isEnded) {
                formerOrg = orgName;
            } else if (!activeOrgs.includes(orgName)) {
                activeOrgs.push(orgName);
            }
        }

        // Select the hero's canonical active organization (preferring profile.preferredOrganization if active)
        let primaryOrg = null;
        if (activeOrgs.length > 0) {
            primaryOrg =
                profile.preferredOrganization && activeOrgs.includes(profile.preferredOrganization)
                    ? profile.preferredOrganization
                    : activeOrgs[0];
        }

        const fullName = `${person.fields.FirstName ?? ''} ${person.fields.LastName ?? ''}`.trim() || profile.name;
        const title = String(person.fields.Title ?? profile.title);

        return {
            name: fullName,
            email: profile.email,
            title,
            memberNumber: profile.memberNumber,
            organization: primaryOrg,
            activeOrganizations: activeOrgs,
            formerOrganization: activeOrgs.length === 0 ? formerOrg : null,
            referenceCodes: [...profile.referenceCodes],
            topicLabel: profile.topicLabel,
            committeeOrChapter: profile.committeeOrChapter,
            eventOrProgram: profile.eventOrProgram,
        };
    });

    const rawStaff = staffPath && fs.existsSync(staffPath)
        ? JSON.parse(fs.readFileSync(staffPath, 'utf8')).staff ?? []
        : [];
    const staff = rawStaff.length > 0
        ? rawStaff.map((s) => ({
              name: `${s.firstName} ${s.lastName}`.trim(),
              email: String(s.email).toLowerCase(),
              handle: String(s.email).split('@')[0].toLowerCase(),
              title: s.title ?? 'ICF Staff',
          }))
        : CANONICAL_STAFF_FALLBACK.map((s) => ({ ...s }));

    return {
        heroes,
        staff,
        organizations: orgRows.length > 0 ? orgRows.map((o) => String(o.fields.Name)) : [],
    };
}

/**
 * Scan existing ad-hoc tick files (`.chunks/loom-tick-*.json` and non-cycle `.append.ndjson` lines)
 * for `mailbox` inside `targetDir` and return the next monotonically increasing ad-hoc tick number
 * (`maxTick + 1`, or `1`).
 *
 * Monthly cycle bundles (`loom-cycle-YYYY-MM.json` / bundles with `Cycle`) live in their own
 * disjoint namespace and never consume or collide with ad-hoc tick numbers.
 */
export function resolveNextInboxTick(targetDir, mailbox = DEFAULT_PRESENTER_EMAIL) {
    const resolvedDir = path.resolve(targetDir);
    const normalizedMailbox = String(mailbox).trim().toLowerCase();
    const mailboxFilePath = path.join(resolvedDir, sanitizeMailboxFilename(normalizedMailbox));
    const basePath = mailboxFilePath.toLowerCase().endsWith('.json')
        ? mailboxFilePath.slice(0, -5)
        : mailboxFilePath;

    let maxTick = 0;

    const chunksDir = `${basePath}.chunks`;
    if (fs.existsSync(chunksDir)) {
        for (const entry of fs.readdirSync(chunksDir)) {
            if (!entry.endsWith('.json') || entry.startsWith('.')) continue;
            if (/^loom-cycle-\d{4}-\d{2}\.json$/i.test(entry)) continue;
            const nameMatch = /^loom-tick-(\d+)\.json$/i.exec(entry);
            if (nameMatch) {
                const n = Number(nameMatch[1]);
                if (Number.isInteger(n) && n > maxTick) maxTick = n;
            }
            try {
                const parsed = JSON.parse(fs.readFileSync(path.join(chunksDir, entry), 'utf8'));
                if (parsed?.Cycle) continue;
                if (Number.isInteger(parsed?.TickNumber) && parsed.TickNumber > maxTick) {
                    maxTick = parsed.TickNumber;
                }
            } catch {
                // Ignore non-tick chunk files written by other drivers
            }
        }
    }

    const ndjsonPath = `${basePath}.append.ndjson`;
    if (fs.existsSync(ndjsonPath)) {
        const lines = fs.readFileSync(ndjsonPath, 'utf8').split('\n').filter((l) => l.trim().length > 0);
        for (const line of lines) {
            try {
                const parsed = JSON.parse(line);
                if (parsed?.Cycle) continue;
                if (Number.isInteger(parsed?.TickNumber) && parsed.TickNumber > maxTick) {
                    maxTick = parsed.TickNumber;
                }
            } catch {
                // Ignore malformed lines
            }
        }
    }

    return maxTick + 1;
}

/**
 * Derive a deterministic cycle specification for a monthly Loom cycle (`YYYY-MM`).
 * Cycles prior to the baseline (`2026-12`) are rejected rather than clamped.
 *
 * Cycle bundles use their own filename (`loom-cycle-YYYY-MM.json`) and cycle-scoped item IDs
 * so they never collide with ad-hoc auto-advance ticks (`loom-tick-NNNN.json`).
 */
export function resolveCycleTickSpec(cycleYm) {
    const match = /^(\d{4})-(\d{2})$/.exec(String(cycleYm ?? '').trim());
    if (!match) {
        throw new Error(`Invalid cycle '${cycleYm}': expected YYYY-MM (e.g. 2026-12).`);
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) {
        throw new Error(`Invalid month in cycle '${cycleYm}'.`);
    }
    const targetMonths = year * 12 + month;
    if (targetMonths < BASELINE_CYCLE_MONTHS) {
        throw new Error(
            `Cycle '${match[1]}-${match[2]}' predates baseline cycle '${BASELINE_INBOX_CYCLE}'; ` +
            `cycles before ${BASELINE_INBOX_CYCLE} are not supported.`,
        );
    }
    const cycleIndex = targetMonths - BASELINE_CYCLE_MONTHS + 1;
    const lastDay = new Date(Date.UTC(year, month, 0));
    const generatedAtIso = new Date(Date.UTC(year, month - 1, lastDay.getUTCDate(), 9, 0, 0)).toISOString();
    return {
        cycle: `${match[1]}-${match[2]}`,
        tickNumber: cycleIndex,
        cycleIndex,
        baseTimestampIso: generatedAtIso,
        generatedAtIso,
        asOfDate: lastDay.toISOString().slice(0, 10),
    };
}

function addMonthsToCycle(cycleYm, offsetMonths) {
    const spec = resolveCycleTickSpec(cycleYm);
    const [y, m] = spec.cycle.split('-').map(Number);
    const total = y * 12 + (m - 1) + offsetMonths;
    const nextYear = Math.floor(total / 12);
    const nextMonth = (total % 12) + 1;
    return `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}`;
}

function formatHeroAffiliationPhrase(hero) {
    if (hero.activeOrganizations && hero.activeOrganizations.length > 1) {
        return `${hero.title}, ${hero.activeOrganizations.join(' / ')}`;
    }
    if (hero.organization) {
        return `${hero.title}, ${hero.organization}`;
    }
    if (hero.formerOrganization) {
        return `Independent ${hero.title} (formerly ${hero.formerOrganization})`;
    }
    return hero.title;
}

function formatHeroSubjectTag(hero) {
    if (hero.organization) {
        return `${hero.name} (${hero.organization})`;
    }
    return `${hero.name} (Independent)`;
}

function resolveSlackChannelForTick(isSharedMemberInbox, tickNumber) {
    if (isSharedMemberInbox) {
        return 'ch-member-inbox-triage';
    }
    const channels = ['ch-wcc-2026', 'ch-sponsor-deals', 'ch-member-renewals', 'ch-academy-ops'];
    return channels[(tickNumber - 1) % channels.length];
}

function resolveTeamsChatForTick(isSharedMemberInbox, tickNumber) {
    if (isSharedMemberInbox) {
        return 'teams-group-member-desk';
    }
    const chats = ['teams-1on1-ashdown', 'teams-1on1-castellanos', 'teams-group-marketing-comms'];
    return chats[(tickNumber - 1) % chats.length];
}

/**
 * Deterministically generate one multi-source Loom simulation tick or monthly cycle bundle
 * covering Email, Calendar, Slack, and Teams with strict causal consistency against canonical
 * More Cheese people, relationships, organizations, orders, deals, and committees.
 *
 * When `cycle` (`YYYY-MM`) is specified, produces cycle-scoped IDs (`*-cycle-YYYY-MM`) and
 * stamps `Cycle: 'YYYY-MM'` on the bundle so monthly cycle appends are completely disjoint
 * from ad-hoc tick appends (`*-tick-NNNN`).
 */
export function generateInboxTickBundle({
    mailbox = DEFAULT_PRESENTER_EMAIL,
    tickNumber,
    cycle,
    baseTimestampIso = DEFAULT_BASE_TIMESTAMP_ISO,
    seed = DEFAULT_LOOM_SEED,
    repoRoot,
    catalog,
}) {
    if (cycle != null && tickNumber != null) {
        throw new Error(`Cannot specify both cycle ('${cycle}') and tickNumber (${tickNumber}).`);
    }

    let effectiveCycle = null;
    let rotationIndex;
    let tickMs;
    let idSegment;
    let displayTag;
    let rngSalt;

    if (cycle != null) {
        const spec = resolveCycleTickSpec(cycle);
        effectiveCycle = spec.cycle;
        rotationIndex = spec.cycleIndex;
        const explicitBase = baseTimestampIso !== DEFAULT_BASE_TIMESTAMP_ISO ? baseTimestampIso : spec.generatedAtIso;
        tickMs = Date.parse(explicitBase);
        if (!Number.isFinite(tickMs)) {
            throw new Error(`Invalid BaseTimestampIso '${baseTimestampIso ?? ''}'.`);
        }
        idSegment = `cycle-${spec.cycle}`;
        displayTag = `Cycle ${spec.cycle}`;
        rngSalt = `cycle:${spec.cycle}`;
    } else {
        if (!Number.isInteger(tickNumber) || tickNumber < 1) {
            throw new Error(`TickNumber must be a positive integer >= 1, received ${tickNumber}.`);
        }
        const baseMs = Date.parse(baseTimestampIso);
        if (!Number.isFinite(baseMs)) {
            throw new Error(`Invalid BaseTimestampIso '${baseTimestampIso ?? ''}'.`);
        }
        rotationIndex = tickNumber;
        tickMs = baseMs + (tickNumber - 1) * FOUR_HOURS_MS;
        const tickTag = String(tickNumber).padStart(4, '0');
        idSegment = `tick-${tickTag}`;
        displayTag = `Tick ${tickTag}`;
        rngSalt = `tick:${tickTag}`;
    }

    const resolvedCatalog = catalog ?? loadMoreCheeseCatalog(repoRoot);
    const normalizedMailbox = String(mailbox).trim().toLowerCase();
    const isSharedMemberInbox = normalizedMailbox === DEFAULT_SHARED_MEMBER_INBOX_EMAIL;
    const tickIso = new Date(tickMs).toISOString();
    const rng = createDeterministicRng(seed, `${normalizedMailbox}:${rngSalt}`);

    const hero = resolvedCatalog.heroes[(rotationIndex - 1) % resolvedCatalog.heroes.length];
    const staff = resolvedCatalog.staff[Math.floor(rng() * resolvedCatalog.staff.length)];
    const prefix = isSharedMemberInbox ? 'loom-mbr' : 'loom-exec';
    const slackChannelId = resolveSlackChannelForTick(isSharedMemberInbox, rotationIndex);
    const teamsChatId = resolveTeamsChatForTick(isSharedMemberInbox, rotationIndex);

    const affiliation = formatHeroAffiliationPhrase(hero);
    const subjectParty = formatHeroSubjectTag(hero);
    const refsList = hero.referenceCodes.join(' / ');
    const signatureOrgLine = hero.activeOrganizations && hero.activeOrganizations.length > 0
        ? hero.activeOrganizations.join(' · ')
        : hero.formerOrganization
            ? `Independent (formerly ${hero.formerOrganization})`
            : 'ICF Member';

    const emailMsg = {
        ID: `${prefix}-msg-${idSegment}`,
        ThreadID: `${prefix}-thread-${idSegment}`,
        Folder: 'Inbox',
        Direction: 'Inbound',
        From: hero.email,
        FromName: hero.name,
        To: normalizedMailbox,
        ToRecipients: [normalizedMailbox],
        CCRecipients: [staff.email],
        BCCRecipients: [],
        Subject: isSharedMemberInbox
            ? `Member Inbox Update [${displayTag}]: ${subjectParty} — ${hero.topicLabel}`
            : `${hero.eventOrProgram} Follow-Up [${displayTag}]: ${subjectParty} — ${hero.topicLabel}`,
        Body:
            `Hi ${isSharedMemberInbox ? 'Member Services' : 'Demo User'},\n\n` +
            `Follow-up from ${hero.name} (${affiliation}, member ${hero.memberNumber}) regarding ` +
            `${hero.topicLabel} with ${hero.committeeOrChapter} ahead of ${hero.eventOrProgram}. ` +
            `Copying ${staff.name} so ${refsList} stay aligned.\n\n` +
            `Best regards,\n${hero.name}\n${signatureOrgLine}`,
        HTMLBody:
            `<p>Hi ${isSharedMemberInbox ? 'Member Services' : 'Demo User'},</p>` +
            `<p>Follow-up from <strong>${hero.name}</strong> (${affiliation}, member <strong>${hero.memberNumber}</strong>) ` +
            `regarding <strong>${hero.topicLabel}</strong> with <strong>${hero.committeeOrChapter}</strong> ` +
            `ahead of <strong>${hero.eventOrProgram}</strong>. Copying ${staff.name} so ` +
            `<strong>${refsList}</strong> stay aligned.</p>` +
            `<p>Best regards,<br/>${hero.name}<br/>${signatureOrgLine}</p>`,
        IsRead: false,
        IsArchived: false,
        IsStarred: false,
        SnoozedUntil: null,
        InternetMessageID: `<${prefix}-${idSegment}@morecheese.example>`,
        CreatedAt: tickIso,
        ReceivedAt: tickIso,
    };

    const evtStartMs = tickMs + 2 * ONE_DAY_MS;
    const evtEndMs = evtStartMs + 45 * 60 * 1000;
    const evtId = `${prefix}-evt-${idSegment}`;
    const calendarEvt = {
        ID: evtId,
        SeriesID: null,
        ICalUID: `ical-${evtId}@morecheese.org`,
        Subject: `ICF Check-In [${displayTag}]: ${subjectParty} — ${hero.committeeOrChapter}`,
        Body:
            `Loom-scheduled session with ${hero.name} (${affiliation}, ${hero.memberNumber}) and ${staff.name} ` +
            `covering ${hero.topicLabel} (${refsList}) for ${hero.eventOrProgram}.`,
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
        ID: `${prefix}-slk-${idSegment}`,
        ChannelID: slackChannelId,
        ThreadTs: null,
        Ts: `${Math.floor(tickMs / 1000)}.${String(rotationIndex).padStart(6, '0')}`,
        SenderEmail: staff.email,
        SenderName: staff.name,
        SenderHandle: staff.handle,
        Body: `[${displayTag}] Logged update with ${subjectParty} (${hero.memberNumber}) on ${hero.topicLabel} [${refsList}] for ${hero.eventOrProgram}.`,
        CreatedAt: tickIso,
        IsRead: false,
    };

    const teamsMsg = {
        ID: `${prefix}-tms-${idSegment}`,
        ChatID: teamsChatId,
        ReplyToMessageID: null,
        SenderEmail: staff.email,
        SenderName: staff.name,
        Body: `[${displayTag}] Quick update: ${subjectParty} confirmed next steps on ${hero.topicLabel} (${refsList}) with ${hero.committeeOrChapter}.`,
        BodyHTML: `<p>[${displayTag}] Quick update: <strong>${subjectParty}</strong> confirmed next steps on <strong>${hero.topicLabel}</strong> (<strong>${refsList}</strong>) with <strong>${hero.committeeOrChapter}</strong>.</p>`,
        CreatedAt: tickIso,
        IsRead: false,
    };

    const bundle = {
        TickNumber: rotationIndex,
        ...(effectiveCycle != null ? { Cycle: effectiveCycle } : {}),
        Mailbox: normalizedMailbox,
        GeneratedAt: tickIso,
        Messages: [emailMsg],
        Events: [calendarEvt],
        SlackMessages: [slackMsg],
        TeamsMessages: [teamsMsg],
    };
    return bundle;
}

function hasExistingNdjsonTick(ndjsonPath, firstMessageId) {
    if (!fs.existsSync(ndjsonPath)) return false;
    return fs.readFileSync(ndjsonPath, 'utf8').includes(`"${firstMessageId}"`);
}

function writeJsonAtomically(filePath, payload) {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = path.join(dir, `.tmp-${process.pid}-${crypto.randomUUID()}.json`);
    fs.writeFileSync(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    fs.renameSync(tmpPath, filePath);
}

/**
 * Append a deterministic Loom simulation tick (`loom-tick-NNNN.json`) or monthly cycle
 * (`loom-cycle-YYYY-MM.json`) into `<base>.chunks/` (default) or `<base>.append.ndjson`
 * without touching the base fixture file or user triage state.
 *
 * - Monthly cycles (`cycle: 'YYYY-MM'`) use their own disjoint filename and cycle-based item IDs
 *   so prior ad-hoc default ticks never block or shadow a monthly cycle append.
 * - When both `tickNumber` and `cycle` are omitted, automatically advances to
 *   `resolveNextInboxTick(targetDir, mailbox)`.
 * - Re-running an explicit `(mailbox, tickNumber)` or `(mailbox, cycle)` is strictly idempotent.
 */
export function appendInboxTick({
    fixtureDir,
    outputDir,
    mailbox = DEFAULT_PRESENTER_EMAIL,
    tickNumber,
    cycle,
    format = 'chunk',
    baseTimestampIso = DEFAULT_BASE_TIMESTAMP_ISO,
    seed = DEFAULT_LOOM_SEED,
    dryRun = false,
    repoRoot,
    catalog,
}) {
    if (format !== 'chunk' && format !== 'ndjson') {
        throw new Error(`Format must be 'chunk' or 'ndjson', received '${format}'.`);
    }
    if (cycle != null && tickNumber != null) {
        throw new Error(`Cannot combine cycle ('${cycle}') with explicit tickNumber (${tickNumber}).`);
    }
    const targetDir = path.resolve(outputDir ?? fixtureDir);
    const normalizedMailbox = String(mailbox).trim().toLowerCase();

    const isCycleMode = cycle != null;
    const cycleSpec = isCycleMode ? resolveCycleTickSpec(cycle) : null;
    const resolvedTick = isCycleMode ? cycleSpec.cycleIndex : (tickNumber ?? resolveNextInboxTick(targetDir, normalizedMailbox));

    const bundle = generateInboxTickBundle({
        mailbox: normalizedMailbox,
        ...(isCycleMode ? { cycle: cycleSpec.cycle } : { tickNumber: resolvedTick }),
        baseTimestampIso,
        seed,
        repoRoot,
        catalog,
    });

    const mailboxFilePath = path.join(targetDir, sanitizeMailboxFilename(normalizedMailbox));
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
        const exists = hasExistingNdjsonTick(ndjsonPath, bundle.Messages[0].ID);
        if (exists || dryRun) {
            return {
                TickNumber: resolvedTick,
                Cycle: cycleSpec ? cycleSpec.cycle : null,
                Mailbox: normalizedMailbox,
                Format: format,
                FilePath: ndjsonPath,
                Written: false,
                SkippedDuplicate: exists,
                AppendedCounts: counts,
                Bundle: bundle,
            };
        }
        fs.mkdirSync(path.dirname(ndjsonPath), { recursive: true });
        fs.appendFileSync(ndjsonPath, `${JSON.stringify(bundle)}\n`, 'utf8');
        return {
            TickNumber: resolvedTick,
            Cycle: cycleSpec ? cycleSpec.cycle : null,
            Mailbox: normalizedMailbox,
            Format: format,
            FilePath: ndjsonPath,
            Written: true,
            SkippedDuplicate: false,
            AppendedCounts: counts,
            Bundle: bundle,
        };
    }

    const chunksDir = `${basePath}.chunks`;
    const chunkFilename = isCycleMode
        ? `loom-cycle-${cycleSpec.cycle}.json`
        : `loom-tick-${String(resolvedTick).padStart(4, '0')}.json`;
    const chunkPath = path.join(chunksDir, chunkFilename);
    const exists = fs.existsSync(chunkPath);
    if (exists || dryRun) {
        return {
            TickNumber: resolvedTick,
            Cycle: cycleSpec ? cycleSpec.cycle : null,
            Mailbox: normalizedMailbox,
            Format: format,
            FilePath: chunkPath,
            Written: false,
            SkippedDuplicate: exists,
            AppendedCounts: counts,
            Bundle: bundle,
        };
    }

    writeJsonAtomically(chunkPath, bundle);
    return {
        TickNumber: resolvedTick,
        Cycle: cycleSpec ? cycleSpec.cycle : null,
        Mailbox: normalizedMailbox,
        Format: format,
        FilePath: chunkPath,
        Written: true,
        SkippedDuplicate: false,
        AppendedCounts: counts,
        Bundle: bundle,
    };
}

/**
 * Run `ticks` sequential Loom ticks (or consecutive monthly cycles when `cycle` is provided)
 * across one or more mailboxes.
 *
 * When both `startTick` and `cycle` are omitted, each mailbox starts at its own
 * `resolveNextInboxTick()` value, enabling continuous ad-hoc appends without colliding with
 * monthly `--cycle` bundles.
 */
export function runLoomInboxTicks({
    fixtureDir,
    outputDir,
    mailboxes = [DEFAULT_PRESENTER_EMAIL, DEFAULT_SHARED_MEMBER_INBOX_EMAIL],
    startTick,
    ticks = 1,
    cycle,
    format = 'chunk',
    baseTimestampIso = DEFAULT_BASE_TIMESTAMP_ISO,
    seed = DEFAULT_LOOM_SEED,
    dryRun = false,
    repoRoot,
}) {
    if (!Number.isInteger(ticks) || ticks < 1) {
        throw new Error(`ticks must be a positive integer >= 1, got ${ticks}`);
    }
    if (format !== 'chunk' && format !== 'ndjson') {
        throw new Error(`format must be 'chunk' or 'ndjson', got ${format}`);
    }
    if (cycle != null && startTick != null) {
        throw new Error(`Cannot combine cycle ('${cycle}') with startTick (${startTick}); pass only one.`);
    }

    if (cycle != null) {
        // Validate baseline & format up front before writing anything
        const startSpec = resolveCycleTickSpec(cycle);
        const targetDir = path.resolve(outputDir ?? fixtureDir);
        const catalog = loadMoreCheeseCatalog(repoRoot);
        const results = [];
        for (const mailbox of mailboxes) {
            for (let offset = 0; offset < ticks; offset++) {
                const targetCycle = offset === 0 ? startSpec.cycle : addMonthsToCycle(startSpec.cycle, offset);
                results.push(
                    appendInboxTick({
                        fixtureDir,
                        outputDir: targetDir,
                        mailbox,
                        cycle: targetCycle,
                        format,
                        baseTimestampIso,
                        seed,
                        dryRun,
                        repoRoot,
                        catalog,
                    }),
                );
            }
        }
        return results;
    }

    if (startTick != null && (!Number.isInteger(startTick) || startTick < 1)) {
        throw new Error(`startTick must be a positive integer >= 1, got ${startTick}`);
    }

    const targetDir = path.resolve(outputDir ?? fixtureDir);
    const catalog = loadMoreCheeseCatalog(repoRoot);
    const results = [];
    for (const mailbox of mailboxes) {
        const baseTick = startTick ?? resolveNextInboxTick(targetDir, mailbox);
        for (let offset = 0; offset < ticks; offset++) {
            const tickNumber = baseTick + offset;
            results.push(
                appendInboxTick({
                    fixtureDir,
                    outputDir: targetDir,
                    mailbox,
                    tickNumber,
                    format,
                    baseTimestampIso,
                    seed,
                    dryRun,
                    repoRoot,
                    catalog,
                }),
            );
        }
    }
    return results;
}

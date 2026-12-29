#!/usr/bin/env node
/**
 * validate-inbox-demo.mjs — Zero-dependency validation gate for More Cheese's
 * Multi-Source Unified Inbox Demo Dataset (`data/inbox/`).
 *
 * Why this exists. More Cheese ships a multi-month, multi-source JSON fixture bundle
 * (`demo.user@morecheese.org.json`, `members@morecheese.org.json`, `manifest.json`, and
 * `collaboration-wiring.json`) consumed by MemberJunction's `LocalJsonCommunicationProvider`
 * and `LocalJsonMultiSourceInboxProvider`, alongside native `MJCollaboration` wiring for
 * `bizapps-collaboration` Spaces. Drift in schema fields, invented organizations/orders/
 * renewals/deals/contracts, wrong entity resolver target names or fields, contradicted
 * person-to-organization relationships, unseeded rule categories, unsupported `SpaceIDs`,
 * missing demo storylines (conflict, busy-chat collapse, confidential redaction, AV-clean
 * PDF), or leaked secrets would silently break live executive demos and T0 self-linking.
 *
 * Plain Node, stdlib only (no DB, no network, no npm install).
 * New here; no sibling-repo port.
 */
import { isDeepStrictEqual } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

const SECRET_PATTERNS = [
    { name: 'OpenAI/Anthropic-style sk- key', regex: /\bsk-[A-Za-z0-9]{16,}\b/ },
    { name: 'GitHub PAT ghp_', regex: /\bghp_[A-Za-z0-9]{20,}\b/ },
    { name: 'AWS Access Key AKIA', regex: /\bAKIA[0-9A-Z]{16}\b/ },
    { name: 'Slack token xoxb/xoxp', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
    { name: 'Private key block', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

const REQUIRED_COLLAB_SPACES = [
    { id: '2AB41022-8DBD-58FA-9809-BC68941CE332', name: 'Awards & Competition Committee' },
    { id: '4566B81F-E175-5AB7-91C9-7C43DDE63EA5', name: 'Food Safety Committee' },
    { id: '4E7E58FA-9271-52E6-B29D-A1A5CF0B6E7C', name: 'Education Committee' },
    { id: '2CF53B30-5EEB-5D3B-BC67-F2166B7FFD96', name: 'France Chapter' },
    { id: 'E3F349BD-BE99-50CC-8A24-C7B1980E95A1', name: 'New England Chapter' },
];

export const REQUIRED_T0_ENTITIES = Object.freeze([
    Object.freeze({ text: 'Henri Dubois', canonicalMatch: 'Henri Dubois', requireUnique: false }),
    Object.freeze({ text: 'henri.dubois.000107@lakemail.example', canonicalMatch: 'henri.dubois.000107@lakemail.example', requireUniquePerEntity: true }),
    Object.freeze({ text: 'Elena Rodriguez', canonicalMatch: 'Elena Rodriguez', requireUnique: false }),
    Object.freeze({ text: 'elena.rodriguez.000101@lakemail.example', canonicalMatch: 'elena.rodriguez.000101@lakemail.example', requireUniquePerEntity: true }),
    Object.freeze({ text: 'Marcus Chen', canonicalMatch: 'Marcus Chen', requireUnique: false }),
    Object.freeze({ text: 'marcus.chen.000102@quillpost.example', canonicalMatch: 'marcus.chen.000102@quillpost.example', requireUniquePerEntity: true }),
    Object.freeze({ text: 'Danielle Okafor', canonicalMatch: 'Danielle Okafor', requireUnique: false }),
    Object.freeze({ text: 'danielle.okafor.000103@mailhaven.example', canonicalMatch: 'danielle.okafor.000103@mailhaven.example', requireUniquePerEntity: true }),
    Object.freeze({ text: 'Fromagerie Saint-Clair', canonicalMatch: 'Fromagerie Saint-Clair', requireUnique: true }),
    Object.freeze({ text: 'Fromagerie Saint-Rémille', canonicalMatch: 'Fromagerie Saint-Rémille', requireUnique: true }),
    Object.freeze({ text: 'Crowfeather Creamery', canonicalMatch: 'Crowfeather Creamery', requireUnique: true }),
    Object.freeze({ text: "Mongers' Row", canonicalMatch: "Mongers' Row", requireUnique: true }),
    Object.freeze({ text: 'World Cheese Cup 2026', canonicalMatch: 'World Cheese Cup 2026', requireUnique: true }),
    Object.freeze({ text: 'ORDER-44821', canonicalMatch: 'ORDER-44821', requireUnique: true }),
    Object.freeze({ text: 'Renewal #R-904', canonicalMatch: 'R-904', requireUnique: true }),
]);

const REQUIRED_HEADLINE_ORGS = [
    'Fromagerie Saint-Clair',
    'Fromagerie Saint-Rémille',
    'Crowfeather Creamery',
    "Mongers' Row",
    'Mistlebrook Dairy',
    'Whitfield Food Safety Training',
    "Marchetti's Salumeria & Formaggio",
    'Alpine Vat & Curd Systems',
    'Normandie Starter Culture Labs',
    'GlacierChain Cold-Freight Logistics',
    'Reedmere Dairy Systems',
    'Winterfen Dairy',
    'Orchardmere Cheese & Provisions',
    'Larkhollow Creamery',
    'Ostergaard & Sons Dairy Supply',
];

/** Known non-member automated senders allowed in demo fixtures (e.g. newsletter auto-archive demo). */
const ALLOWED_AUTOMATED_SENDERS = new Set([
    'digest@artisan-dairy-wire.example',
]);

/** Core / virtual MJ entity fields not stored as standalone `generated/` directories. */
const BUILTIN_ENTITY_FIELDS = new Map([
    ['MJ: Users', new Set(['ID', 'Name', 'FirstName', 'LastName', 'Email', 'Title'])],
    ['MJ_BizApps_Collaboration: Spaces', new Set(['ID', 'Name', 'Description', 'SpaceTypeID', 'OwnerID'])],
]);

/** Extra computed/view columns present on generated MJ / BizApps entity views (e.g. `vwPeople.DisplayName`). */
const VIRTUAL_ENTITY_VIEW_FIELDS = new Map([
    ['MJ_BizApps_Common: People', new Set(['DisplayName'])],
]);

const SLACK_TS_REGEX = /^\d+(?:\.\d+)?$/;
const FOUR_MONTHS_MS = 120 * 24 * 60 * 60 * 1000;

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readJson(filePath, errors) {
    if (!fs.existsSync(filePath)) {
        errors.push(`Missing required file: ${filePath}`);
        return null;
    }
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
        errors.push(`Invalid JSON in ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
        return null;
    }
}

function loadGeneratedRows(generatedRoot, subdir) {
    const dirPath = path.join(generatedRoot, subdir);
    if (!fs.existsSync(dirPath)) return [];
    const rows = [];
    for (const file of fs.readdirSync(dirPath).filter((f) => f.endsWith('.json') && f !== '.mj-sync.json').sort()) {
        const parsed = JSON.parse(fs.readFileSync(path.join(dirPath, file), 'utf8'));
        if (Array.isArray(parsed)) rows.push(...parsed);
    }
    return rows;
}

function loadGeneratedEntitySchemaMap(generatedRoot) {
    const schemaMap = new Map();
    for (const [entityName, fields] of BUILTIN_ENTITY_FIELDS) {
        schemaMap.set(entityName, new Set(fields));
    }
    if (!fs.existsSync(generatedRoot)) return schemaMap;

    for (const entry of fs.readdirSync(generatedRoot, { withFileTypes: true })) {
        const dirPath = path.join(generatedRoot, entry.name);
        if (!entry.isDirectory() && !(entry.isSymbolicLink() && fs.statSync(dirPath).isDirectory())) continue;
        const syncPath = path.join(dirPath, '.mj-sync.json');
        if (!fs.existsSync(syncPath)) continue;
        try {
            const syncCfg = JSON.parse(fs.readFileSync(syncPath, 'utf8'));
            const entityName = syncCfg?.entity;
            if (!entityName) continue;
            let fieldSet = schemaMap.get(entityName);
            if (!fieldSet) {
                fieldSet = new Set(['ID']);
                schemaMap.set(entityName, fieldSet);
            }
            const extraViewFields = VIRTUAL_ENTITY_VIEW_FIELDS.get(entityName);
            if (extraViewFields) {
                for (const vf of extraViewFields) fieldSet.add(vf);
            }
            const dataFiles = fs
                .readdirSync(dirPath)
                .filter((f) => f.endsWith('.json') && f !== '.mj-sync.json')
                .sort();
            if (dataFiles.length > 0) {
                const sampleRows = JSON.parse(fs.readFileSync(path.join(dirPath, dataFiles[0]), 'utf8'));
                if (Array.isArray(sampleRows)) {
                    for (const row of sampleRows.slice(0, 10)) {
                        for (const key of Object.keys(row?.fields ?? {})) {
                            fieldSet.add(key);
                        }
                    }
                }
            }
        } catch {
            // Skip malformed optional dirs; real repo dirs are checked by check-metadata-closure.mjs
        }
    }
    return schemaMap;
}

function extractSignatureLines(body, senderName) {
    const unquoted = String(body ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0 && !line.startsWith('>'));
    if (senderName) {
        for (let i = unquoted.length - 1; i >= 0; i--) {
            const line = unquoted[i];
            if (line === senderName || line === `— ${senderName}` || line === `- ${senderName}`) {
                return unquoted.slice(i);
            }
        }
    }
    return unquoted.slice(-2);
}

function findNonOverlappingOrgs(text, allOrgNamesSorted) {
    const matched = [];
    let masked = text;
    for (const orgName of allOrgNamesSorted) {
        if (!masked.includes(orgName)) continue;
        const bounded = new RegExp(`(?<![A-Za-z0-9])${escapeRegex(orgName)}(?![A-Za-z0-9])`, 'g');
        if (bounded.test(masked)) {
            matched.push(orgName);
            masked = masked.replace(bounded, (m) => ' '.repeat(m.length));
        }
    }
    return matched;
}

/**
 * Load canonical entity records keyed by MJ `EntityName` from `generated/`, `config/users/`,
 * and `data/spaces/spaces.plan.json`, deduplicating multi-pass directories (e.g. `meetings-open`
 * + `meetings`) by primary key so T0 entity resolution checks real committed records.
 */
export function loadCanonicalRecordsByEntity(repoRoot) {
    const byEntity = new Map();
    const seenByEntity = new Map();

    const addRecord = (entityName, id, fields) => {
        if (!entityName || !fields) return;
        let list = byEntity.get(entityName);
        let seen = seenByEntity.get(entityName);
        if (!list) {
            list = [];
            seen = new Set();
            byEntity.set(entityName, list);
            seenByEntity.set(entityName, seen);
        }
        const key = id ? String(id).trim().toUpperCase() : null;
        if (key && seen.has(key)) return;
        if (key) seen.add(key);
        list.push({ id: key ?? `anon-${list.length}`, fields });
    };

    const generatedRoot = path.join(repoRoot, 'generated');
    if (fs.existsSync(generatedRoot)) {
        const dirs = fs
            .readdirSync(generatedRoot, { withFileTypes: true })
            .filter((e) => e.isDirectory() || (e.isSymbolicLink() && fs.statSync(path.join(generatedRoot, e.name)).isDirectory()))
            .map((e) => e.name)
            .sort();
        for (const dirName of dirs) {
            const dirPath = path.join(generatedRoot, dirName);
            const syncPath = path.join(dirPath, '.mj-sync.json');
            if (!fs.existsSync(syncPath)) continue;
            let entityName;
            try {
                entityName = JSON.parse(fs.readFileSync(syncPath, 'utf8'))?.entity;
            } catch {
                continue;
            }
            if (!entityName) continue;
            const files = fs
                .readdirSync(dirPath)
                .filter((f) => f.endsWith('.json') && f !== '.mj-sync.json')
                .sort();
            for (const file of files) {
                let parsed;
                try {
                    parsed = JSON.parse(fs.readFileSync(path.join(dirPath, file), 'utf8'));
                } catch {
                    continue;
                }
                const rows = Array.isArray(parsed) ? parsed : [parsed];
                for (const row of rows) {
                    if (!row || typeof row !== 'object' || !row.fields) continue;
                    const fields = { ...row.fields };
                    if (entityName === 'MJ_BizApps_Common: People' && !fields.DisplayName) {
                        fields.DisplayName = `${fields.FirstName ?? ''} ${fields.LastName ?? ''}`.trim();
                    }
                    addRecord(entityName, row.primaryKey?.ID ?? fields.ID, fields);
                }
            }
        }
    }

    const usersDir = path.join(repoRoot, 'config', 'users');
    if (fs.existsSync(usersDir)) {
        for (const file of fs.readdirSync(usersDir).filter((f) => f.endsWith('.json') && f !== '.mj-sync.json').sort()) {
            try {
                const parsed = JSON.parse(fs.readFileSync(path.join(usersDir, file), 'utf8'));
                const rows = Array.isArray(parsed) ? parsed : [parsed];
                for (const row of rows) {
                    if (row?.fields) {
                        addRecord('MJ: Users', row.primaryKey?.ID ?? row.fields.ID, row.fields);
                    }
                }
            } catch {
                // ignore
            }
        }
    }

    const spacesPlanPath = path.join(repoRoot, 'data', 'spaces', 'spaces.plan.json');
    if (fs.existsSync(spacesPlanPath)) {
        try {
            const spacesPlan = JSON.parse(fs.readFileSync(spacesPlanPath, 'utf8'));
            for (const sp of spacesPlan.spaces ?? []) {
                addRecord('MJ_BizApps_Collaboration: Spaces', sp.id, {
                    ID: sp.id,
                    Name: sp.name,
                    Description: sp.description ?? '',
                });
            }
        } catch {
            // ignore
        }
    }

    return byEntity;
}

/**
 * Resolve every required T0 entity entry strictly through `resolverTargets` against
 * `canonicalRecordsByEntity`, mirroring `DeterministicT0Resolver`'s DisplayField / CodeField lookup.
 * Returns `{ resolved, errors }`.
 */
export function resolveRequiredT0Entities(requiredEntries, resolverTargets, canonicalRecordsByEntity) {
    const errors = [];
    const resolved = [];

    for (const rawEntry of requiredEntries) {
        const entry =
            typeof rawEntry === 'string'
                ? { text: rawEntry, canonicalMatch: rawEntry, requireUnique: false }
                : rawEntry;
        const needle = String(entry.canonicalMatch ?? entry.text ?? '').trim().toLowerCase();
        const matches = [];
        const seenMatches = new Set();

        for (const target of resolverTargets ?? []) {
            const records = canonicalRecordsByEntity.get(target.EntityName) ?? [];
            for (const rec of records) {
                const displayVal = rec.fields?.[target.DisplayField];
                const codeVal = target.CodeField ? rec.fields?.[target.CodeField] : undefined;
                const displayMatched =
                    typeof displayVal === 'string' && displayVal.trim().toLowerCase() === needle;
                const codeMatched =
                    typeof codeVal === 'string' && codeVal.trim().toLowerCase() === needle;
                if (!displayMatched && !codeMatched) continue;
                const dedupKey = `${target.EntityName}:${rec.id}`;
                if (seenMatches.has(dedupKey)) continue;
                seenMatches.add(dedupKey);
                matches.push({
                    entityName: target.EntityName,
                    recordId: rec.id,
                    matchedField: codeMatched ? target.CodeField : target.DisplayField,
                    matchedValue: String(codeMatched ? codeVal : displayVal),
                });
            }
        }

        if (matches.length === 0) {
            errors.push(
                `T0 entity '${entry.text}' (canonical token '${entry.canonicalMatch}') cannot resolve through any configured entityResolverTarget in manifest.json`,
            );
        } else if (entry.requireUnique && matches.length > 1) {
            const summary = matches.map((m) => `${m.entityName}[${m.recordId}]`).join(', ');
            errors.push(
                `T0 entity '${entry.text}' resolved ambiguously to ${matches.length} canonical records (${summary})`,
            );
        } else if (entry.requireUniquePerEntity) {
            const countByEntity = new Map();
            for (const m of matches) {
                countByEntity.set(m.entityName, (countByEntity.get(m.entityName) ?? 0) + 1);
            }
            const dupEntities = [...countByEntity.entries()].filter(([, count]) => count > 1);
            if (dupEntities.length > 0) {
                const summary = dupEntities.map(([ent, c]) => `${ent}(${c})`).join(', ');
                errors.push(
                    `T0 entity '${entry.text}' matched multiple duplicate records within the same entity (${summary})`,
                );
            } else {
                resolved.push({
                    text: entry.text,
                    canonicalMatch: entry.canonicalMatch,
                    matches,
                });
            }
        } else {
            resolved.push({
                text: entry.text,
                canonicalMatch: entry.canonicalMatch,
                matches,
            });
        }
    }

    return { resolved, errors };
}

// ── RULE 8e — Published semantic examples must stay within the reviewed ICF cast and copy.
// Mark the approved spans independently of the JSON offsets so a coordinated change to
// both the mailbox and the plan cannot accidentally publish unrelated correspondence.
const PRESENTER = 'demo.user@morecheese.org';
const HENRI = 'henri.dubois.000107@lakemail.example';
const NOOR = 'n.rahimi@morecheese.example';
const CHAT = 'teams-1on1-rahimi';
const AGREEMENT = 'hold the announcement until the sponsor confirms delivery';
const INVOICE_THREAD = 'thread-saint-clair-invoice';
const SEMANTIC_EXAMPLES = {
    A: {
        messageId: 'mc-semantic-pavilion', threadId: 'thread-saint-clair-cold-chain',
        subject: 'Saint-Clair — World Cheese Cup pavilion and cold-chain review',
        copy: 'Bonjour Claire,\n\nBefore we finalize [draft|ORDER-44821] for [organization|Fromagerie Saint-Clair] at [meeting|World Cheese Cup 2026], could you send the [dropbox|cold-chain contingency review] and the [artifact|Transatlantic Cold-Chain & Tariff Impact Analysis]?\n\nWe also need to follow the [policy|sponsor receiving policy] and resolve the [issue|previous invoice routing issue] before confirming delivery.\n\nMerci,\nHenri Dubois',
    },
    B: {
        messageId: 'tms-semantic-release', threadId: CHAT,
        copy: `Claire, can we publish [person|Henri Dubois]’s pavilion announcement once the receiving team signs off? I’m checking our earlier commitment to [commitment|${AGREEMENT}].`,
    },
    C: {
        messageId: 'mc-semantic-invoice', threadId: INVOICE_THREAD, subject: 'Checking the billing contact',
        copy: 'Could you check invoice [sale|ORD-X-ICF-000107:2026:3]? Our accounts team is concerned about the [issue|earlier invoice routing problem] after the billing contact changed.',
    },
    D: {
        messageId: 'tms-semantic-comparison', threadId: CHAT,
        copy: 'Can you compare the Platinum Equipment Pavilion deal [deal|ICF-SPN-2026-001] with Henri’s keynote pavilion order [draft|ORDER-44821] before we release the sponsor briefing?',
    },
};

function expectedSpans(copy) {
    const anchors = [];
    let removed = 0;
    const body = copy.replace(/\[(\w+)\|([^\]]+)\]/g, (token, target, text, offset) => {
        const start = offset - removed;
        removed += token.length - text.length;
        const visualCategory = ['issue', 'commitment'].includes(target) ? 'SimilarOrCommitment'
            : ['dropbox', 'artifact', 'policy'].includes(target) ? 'DocumentOrPolicy' : 'EntityRecord';
        anchors.push({ text, start, end: start + text.length, target, visualCategory });
        return text;
    });
    return { body, anchors };
}

function validateSemanticMessage(mailbox, example, errors) {
    const { messageId, threadId, subject, copy } = example;
    const messages = subject ? mailbox.Messages : mailbox.TeamsMessages;
    const msg = messages?.find((row) => row.ID === messageId);
    const { body } = expectedSpans(copy);
    const allowedFields = subject
        ? ['ThreadID', 'Folder', 'Direction', 'From', 'FromName', 'To', 'ToRecipients', 'CCRecipients', 'BCCRecipients',
            'Subject', 'HTMLBody', 'IsArchived', 'IsStarred', 'SnoozedUntil', 'InternetMessageID', 'ReceivedAt']
        : ['ChatID', 'ReplyToMessageID', 'SenderEmail', 'SenderName', 'BodyHTML'];
    const allowed = new Set(['ID', 'Body', 'CreatedAt', 'IsRead', ...allowedFields]);
    if (msg && Object.keys(msg).some((key) => !allowed.has(key))) errors.push(`${messageId}: unexpected message fields`);
    const validEnvelope = subject
        ? msg?.ThreadID === threadId && msg.Subject === subject && msg.From === HENRI && msg.FromName === 'Henri Dubois'
            && msg.Folder === 'Inbox' && msg.Direction === 'Inbound' && msg.To === PRESENTER && isDeepStrictEqual(msg.ToRecipients, [PRESENTER])
            && isDeepStrictEqual(msg.CCRecipients, []) && isDeepStrictEqual(msg.BCCRecipients, [])
            && msg.InternetMessageID === `<${messageId}@lakemail.example>`
        : msg?.ChatID === CHAT && msg.SenderName === 'Noor Rahimi' && msg.SenderEmail === NOOR
            && msg.ReplyToMessageID === (messageId === SEMANTIC_EXAMPLES.B.messageId ? 'tms-semantic-agreement' : null);
    if (!validEnvelope || msg?.Body !== body) errors.push(`${messageId}: missing or unapproved ICF message or participants`);
    // Only the fixture's small formatting vocabulary is allowed, including nested inline runs.
    const html = String((subject ? msg?.HTMLBody : msg?.BodyHTML) ?? '');
    const rendered = html.replaceAll('</p><p>', '\n\n').replaceAll('<br/>', '\n')
        .replace(/<\/?(?:p|strong|em)>/g, '').replaceAll('&amp;', '&');
    if (rendered !== body || (messageId === SEMANTIC_EXAMPLES.A.messageId && !/<strong>[^<]*<em>[^<]+<\/em><\/strong>/.test(html))) {
        errors.push(`${messageId}: HTML must preserve approved text and formatting`);
    }
    return msg;
}

function validateSemanticThreads(mailbox, targets, errors) {
    const threads = new Set(Object.values(SEMANTIC_EXAMPLES).map((e) => e.threadId));
    const ids = new Set(Object.values(SEMANTIC_EXAMPLES).map((e) => e.messageId));
    ids.add('mc-semantic-followup');
    ids.add('tms-semantic-agreement');
    for (const msg of [...(mailbox.Messages ?? []), ...(mailbox.TeamsMessages ?? [])]) {
        if (threads.has(msg?.ThreadID ?? msg?.ChatID) && !ids.has(msg.ID)) errors.push('Unreviewed message in semantic thread');
    }
    const chat = mailbox.TeamsChats?.find((row) => row.ID === CHAT);
    const participants = [{ Email: PRESENTER, Name: 'Claire Dubois' }, { Email: NOOR, Name: 'Noor Rahimi' }];
    if (chat?.ChatType !== 'OneOnOne' || !isDeepStrictEqual(chat.Participants, participants)
        || chat.Topic !== 'Noor Rahimi — Sponsor briefing') errors.push('Invalid private ICF Teams chat');
    const original = validateSemanticMessage(mailbox, {
        messageId: 'tms-semantic-agreement', threadId: CHAT,
        copy: `Claire, we agreed to ${AGREEMENT}. I’ll keep the Saint-Clair copy on hold.`,
    }, errors);
    const reply = mailbox.TeamsMessages?.find((m) => m.ID === SEMANTIC_EXAMPLES.B.messageId);
    if (!isDeepStrictEqual(targets.commitment, { chatId: CHAT, messageId: original?.ID })
        || reply?.ReplyToMessageID !== original?.ID || !(Date.parse(original?.CreatedAt) < Date.parse(reply?.CreatedAt))) {
        errors.push('Missing earlier authorized Teams commitment');
    }
    const later = validateSemanticMessage(mailbox, {
        messageId: 'mc-semantic-followup', threadId: INVOICE_THREAD, subject: 'Re: Checking the billing contact',
        copy: 'Could you confirm who received ORD-X-ICF-000107:2026:3? We want to avoid sending the invoice to the old billing contact again.',
    }, errors);
    const invoice = mailbox.Messages?.find((m) => m.ID === SEMANTIC_EXAMPLES.C.messageId);
    if (!(Date.parse(later?.ReceivedAt) > Date.parse(invoice?.ReceivedAt))) errors.push('Missing later invoice follow-up');
}

function validateSemanticRecords(targets, records, errors) {
    const orders = 'MJ_BizApps_Orders: Order Headers';
    const required = {
        draft: [orders, 'OrderNumber', 'ORDER-44821'],
        sale: [orders, 'OrderNumber', 'ORD-X-ICF-000107:2026:3'],
        person: ['MJ_BizApps_Common: People', 'Email', HENRI],
        organization: ['MJ_BizApps_Common: Organizations', 'Name', 'Fromagerie Saint-Clair'],
        meeting: ['MJ_BizApps_Tasks: Meetings', 'Name', 'World Cheese Cup 2026'],
        issue: ['MJ_BizApps_Issues: Issues', 'IssueNumber', 'MC-0117'],
        deal: ['MJ_BizApps_Sales: Deals', 'DealNumber', 'ICF-SPN-2026-001'],
    };
    for (const [name, [entity, field, key]] of Object.entries(required)) {
        const row = records.get(entity)?.find((r) => r.fields[field] === key);
        if (!row || !isDeepStrictEqual(targets[name], { entity, recordId: row.id, key })) {
            errors.push(`Invalid semantic record: ${name} (${key})`);
            continue;
        }
        if (entity === orders && (row.fields.Status !== (name === 'draft' ? 'Draft' : 'Confirmed')
            || row.fields.OrderType !== 'Sale' || row.fields.BillToPersonID !== targets.person?.recordId)) {
            errors.push(`Incorrect order status or bill-to person for ${key}`);
        }
        if (name === 'person' && row.fields.DisplayName !== 'Henri Dubois') errors.push('Incorrect Henri Dubois record');
        if (name === 'deal' && !row.fields.Name?.includes('Platinum Equipment Pavilion')) errors.push('Incorrect equipment deal');
    }
}

function validateSemanticDocuments(root, targets, errors) {
    const read = (file) => readJson(path.join(root, file), errors);
    const contains = (file, text) => fs.existsSync(path.join(root, file)) && fs.readFileSync(path.join(root, file), 'utf8').includes(text);
    const account = read('config/file-storage-accounts/.636e204b.json')?.[0];
    const source = read('config/content-sources/.content-sources.json')?.find((r) => r.fields.Name === 'More Cheese vault — internal (Dropbox)');
    let storage;
    try {
        storage = JSON.parse(source?.fields.Configuration ?? '{}');
    } catch {
        errors.push('Invalid internal Dropbox source configuration');
    }
    const deck = 'vault/internal/decks/2019/2019-10-31-cold-chain-and-credential-review.md';
    const title = 'Cold-chain contingency review and member complaint response';
    if (!account?.fields.IncludeInGlobalSearch || account.fields.ProviderID !== '@lookup:MJ: File Storage Providers.Name=Dropbox'
        || account.fields.Name !== 'More Cheese Dropbox' || storage?.PathPrefix !== 'vault/internal'
        || storage.FileStorageProviderKey !== 'Dropbox Storage'
        || !contains(deck, `title: "${title}"`) || !isDeepStrictEqual(targets.dropbox, {
            accountId: account.primaryKey?.ID, contentSourceId: source.primaryKey?.ID, path: deck, title,
        })) errors.push('Invalid Dropbox deck provenance');

    const doc = 'docs/transatlantic-cold-chain-tariff-analysis-2026.md';
    const report = read('metadata/artifacts/.research-reports.json')?.find((r) =>
        r.relatedEntities?.['MJ: Artifact Versions']?.some((v) => v.fields.Content === '@file:' + doc));
    const artifactPath = 'metadata/artifacts/' + doc;
    if (read('metadata/artifacts/.mj-sync.json')?.entity !== 'MJ: Artifacts'
        || !report?.fields?.Name?.startsWith('Transatlantic Cold-Chain & Tariff Impact Analysis')
        || !contains(artifactPath, '# ' + report.fields.Name) || report.fields.Visibility !== 'Always'
        || !isDeepStrictEqual(targets.artifact, { entity: 'MJ: Artifacts', recordId: report.primaryKey?.ID, path: artifactPath })) {
        errors.push('Invalid MJ artifact provenance');
    }

    const policy = read('metadata/graph-concepts/.sponsor-receiving.json')?.[0];
    const fields = policy?.fields;
    if (read('metadata/graph-concepts/.mj-sync.json')?.entity !== 'MJ: Graph Concepts'
        || !read('metadata/.mj-sync.json')?.directoryOrder?.includes('graph-concepts')
        || fields?.Name !== 'Sponsor receiving policy' || fields.Status !== 'Approved' || fields.Origin !== 'Declared'
        || ['ApprovalMode', 'ApprovedByUserID', 'ApprovedAt'].some((field) => field in fields)
        || !(Date.parse(fields.EffectiveFrom) <= Date.parse('2026-12-25')) || fields.EffectiveTo != null
        || fields.GraphID !== '@lookup:MJ: Graphs.Name=MJ Canon' || fields.ConceptTypeID !== '@lookup:MJ: Graph Concept Types.Name=Policy'
        || fields.AuthorityTierID !== '@lookup:MJ: Graph Authority Tiers.Name=Executive SOP'
        || !isDeepStrictEqual(targets.policy, { entity: 'MJ: Graph Concepts', recordId: policy.primaryKey?.ID, graph: 'MJ Canon', authority: 'Executive SOP' })) {
        errors.push('Invalid governed Canon policy');
    }
}

function validateSemanticMentions(root, mailbox, manifest, records, errors) {
    const file = 'semantic-mentions.plan.json';
    const plan = readJson(path.join(root, 'data/inbox', file), errors);
    const december = readJson(path.join(root, 'data/plans/2026-12-inbox-demo.plan.json'), errors);
    const users = records.get('MJ: Users') ?? [];
    const account = manifest.accounts?.find((a) => a.addressOrHandle === PRESENTER);
    if (account?.accountScope !== 'Personal' || account.ownerUserId !== manifest.presenter?.userId
        || account.fixtureFile !== PRESENTER + '.json' || account.syncPolicy?.FixtureFile !== account.fixtureFile
        || !['Email', 'Teams'].every((channel) => account.syncPolicy.Sources?.includes(channel))) {
        errors.push('Missing personal Email and Teams access for semantic demo');
    }
    if (manifest.semanticMentionsFile !== file || december?.semanticMentionsFile !== '../inbox/' + file
        || plan?.mailbox !== PRESENTER || mailbox.Mailbox !== PRESENTER || manifest.presenter?.email !== PRESENTER
        || !users.some((r) => r.id === manifest.presenter.userId && r.fields.Email === PRESENTER)
        || !users.some((r) => r.fields.Email === NOOR && r.fields.Name === 'Noor Rahimi')) {
        errors.push('Invalid semantic plan reference or ICF presenter/staff identity');
    }
    if (!plan?.targets || !plan.scenarios) return errors.push('Missing semantic targets or scenarios');
    validateSemanticRecords(plan.targets, records, errors);
    validateSemanticDocuments(root, plan.targets, errors);
    validateSemanticThreads(mailbox, plan.targets, errors);
    for (const [id, example] of Object.entries(SEMANTIC_EXAMPLES)) {
        validateSemanticMessage(mailbox, example, errors);
        const { messageId, threadId, subject, copy } = example;
        const expected = { messageId, threadId, channel: subject ? 'Email' : 'Teams', anchors: expectedSpans(copy).anchors };
        if (id === 'C') expected.afterDismissal = {
            target: 'issue', messageId: 'mc-semantic-followup', suppressedText: 'sending the invoice to the old billing contact again',
        };
        if (!isDeepStrictEqual(plan.scenarios[id], expected)) errors.push(`Scenario ${id}: incorrect thread, anchors or visual categories`);
    }
    if (Object.keys(plan.targets).length !== 11 || Object.keys(plan.scenarios).length !== 4
        || Object.keys(plan).length !== 4 || plan.offsets !== 'Body, UTF-16, zero-based, end exclusive') {
        errors.push('Unexpected semantic plan content');
    }
}

function validateCanonicalCrossChecks(repoRoot, allMessages, combinedText, manifest, demoMailbox, errors) {
    const generatedRoot = path.join(repoRoot, 'generated');
    if (!fs.existsSync(generatedRoot)) return errors.push('Missing generated semantic records');

    const orgRows = loadGeneratedRows(generatedRoot, 'organizations');
    const salesAccountRows = loadGeneratedRows(generatedRoot, 'sales-accounts');
    const orderRows = loadGeneratedRows(generatedRoot, 'orders');
    const dealRows = loadGeneratedRows(generatedRoot, 'sales-deals');
    const contractRows = loadGeneratedRows(generatedRoot, 'contracts');
    const memberProfileRows = loadGeneratedRows(generatedRoot, 'member-profiles');
    const peopleRows = loadGeneratedRows(generatedRoot, 'people');
    const salesContactRows = loadGeneratedRows(generatedRoot, 'sales-contacts');
    const relationshipRows = loadGeneratedRows(generatedRoot, 'relationships');

    // ── RULE 8a — Canonical organizations & sales accounts ──
    const canonicalOrgs = new Set();
    const orgNameById = new Map();
    for (const row of orgRows) {
        const name = row?.fields?.Name;
        if (name) {
            canonicalOrgs.add(name);
            if (row?.primaryKey?.ID) orgNameById.set(String(row.primaryKey.ID).toUpperCase(), name);
        }
    }
    const salesAccountById = new Map();
    for (const row of salesAccountRows) {
        const name = row?.fields?.Name;
        if (name) {
            canonicalOrgs.add(name);
            if (row?.primaryKey?.ID) salesAccountById.set(String(row.primaryKey.ID).toUpperCase(), name);
        }
    }
    if (canonicalOrgs.size > 0) {
        for (const reqOrg of REQUIRED_HEADLINE_ORGS) {
            if (!canonicalOrgs.has(reqOrg)) {
                errors.push(`Canonical organization/account '${reqOrg}' not found in generated/organizations or generated/sales-accounts`);
            }
            if (!combinedText.includes(reqOrg)) {
                errors.push(`Canonical headline organization '${reqOrg}' not referenced in data/inbox/ fixtures`);
            }
        }
    }

    // ── RULE 8b — Canonical orders & renewal codes (every code cited MUST exist in generated/orders) ──
    if (orderRows.length > 0) {
        const canonicalOrderNumbers = new Set(orderRows.map((r) => r?.fields?.OrderNumber).filter(Boolean));
        for (const requiredCode of ['ORDER-44821', 'R-904']) {
            if (!canonicalOrderNumbers.has(requiredCode)) {
                errors.push(`Required headline order/renewal code '${requiredCode}' not found in generated/orders`);
            }
        }
        const citedOrderCodes = new Set(
            [...combinedText.matchAll(/\b(?:ORDER-\d+|ORD-[A-Z0-9:-]+|R-\d{3,})\b/g)].map((m) => m[0]),
        );
        for (const code of citedOrderCodes) {
            if (!canonicalOrderNumbers.has(code)) {
                errors.push(`Fixture cites unknown order/renewal code '${code}' not present in generated/orders`);
            }
        }
    }

    // ── RULE 8c — Canonical deals, contracts, and member numbers ──
    if (dealRows.length > 0) {
        const canonicalDeals = new Set(dealRows.map((r) => r?.fields?.DealNumber).filter(Boolean));
        const citedDeals = new Set([...combinedText.matchAll(/\bICF-SPN-\d{4}-\d{3}\b/g)].map((m) => m[0]));
        for (const code of citedDeals) {
            if (!canonicalDeals.has(code)) {
                errors.push(`Fixture cites unknown sponsorship deal '${code}' not present in generated/sales-deals`);
            }
        }
    }

    if (contractRows.length > 0) {
        const canonicalContracts = new Set(contractRows.map((r) => r?.fields?.ContractNumber).filter(Boolean));
        const citedContracts = new Set([...combinedText.matchAll(/\bCTR-ICF-SPN-\d{4}-\d{3}\b/g)].map((m) => m[0]));
        for (const code of citedContracts) {
            if (!canonicalContracts.has(code)) {
                errors.push(`Fixture cites unknown contract '${code}' not present in generated/contracts`);
            }
        }
    }

    if (memberProfileRows.length > 0) {
        const canonicalMembers = new Set(memberProfileRows.map((r) => r?.fields?.MemberNumber).filter(Boolean));
        const citedMembers = new Set([...combinedText.matchAll(/\bICF-\d{6}\b/g)].map((m) => m[0]));
        for (const code of citedMembers) {
            if (!canonicalMembers.has(code)) {
                errors.push(`Fixture cites unknown member number '${code}' not present in generated/member-profiles`);
            }
        }
    }

    // ── RULE 8d — Canonical sender identity & person-to-organization relationship consistency ──
    if (peopleRows.length > 0 && relationshipRows.length > 0 && orgNameById.size > 0) {
        const personByEmail = new Map();
        const personById = new Map();
        for (const row of peopleRows) {
            const email = String(row?.fields?.Email ?? '').toLowerCase();
            const id = String(row?.primaryKey?.ID ?? '').toUpperCase();
            if (!email || !id) continue;
            const info = {
                id,
                email,
                name: `${row.fields.FirstName ?? ''} ${row.fields.LastName ?? ''}`.trim(),
                activeOrgs: new Set(),
                endedOrgs: new Set(),
            };
            personByEmail.set(email, info);
            personById.set(id, info);
        }

        for (const rel of relationshipRows) {
            const pid = String(rel?.fields?.FromPersonID ?? '').toUpperCase();
            const oid = String(rel?.fields?.ToOrganizationID ?? '').toUpperCase();
            const person = personById.get(pid);
            const orgName = orgNameById.get(oid);
            if (!person || !orgName) continue;
            const isEnded = String(rel?.fields?.Status ?? '').toLowerCase() === 'ended' || Boolean(rel?.fields?.EndDate);
            if (isEnded) person.endedOrgs.add(orgName);
            else person.activeOrgs.add(orgName);
        }

        const salesContactEmails = new Set(
            salesContactRows.map((r) => String(r?.fields?.Email ?? '').toLowerCase()).filter(Boolean),
        );

        const allOrgNamesSorted = [...canonicalOrgs].sort((a, b) => b.length - a.length);

        const activePeopleInFixtures = new Map();
        for (const { label, msg } of allMessages) {
            const fromEmail = String(msg.From ?? '').toLowerCase();
            const isInternal =
                fromEmail.endsWith('@morecheese.org') ||
                fromEmail.endsWith('@morecheese.example') ||
                ALLOWED_AUTOMATED_SENDERS.has(fromEmail);
            if (!isInternal && !personByEmail.has(fromEmail) && !salesContactEmails.has(fromEmail)) {
                errors.push(`${label}: Message '${msg.ID}' sender '${msg.From}' not found in generated/people or generated/sales-contacts`);
            }

            const person = personByEmail.get(fromEmail);
            if (!person) continue;
            activePeopleInFixtures.set(person.email, person);

            const sigLines = extractSignatureLines(msg.Body, person.name);
            for (const line of sigLines) {
                for (const orgName of findNonOverlappingOrgs(line, allOrgNamesSorted)) {
                    const formerPattern = new RegExp(`\\bformer(?:ly)?\\b[^\\n]{0,20}${escapeRegex(orgName)}`, 'i');
                    if (formerPattern.test(line)) {
                        if (!person.endedOrgs.has(orgName)) {
                            errors.push(
                                `${label}: Message '${msg.ID}' cites '${person.name}' as formerly at '${orgName}', ` +
                                `which is not an ended relationship in generated/relationships`,
                            );
                        }
                    } else if (!person.activeOrgs.has(orgName)) {
                        errors.push(
                            `${label}: Message '${msg.ID}' attributes '${person.name}' to active organization '${orgName}', ` +
                            `contradicting generated/relationships (active: [${[...person.activeOrgs].join(', ') || 'none'}])`,
                        );
                    }
                }
            }
        }

        // Also catch inline "<Person Name> (<Org>)" or "<Person Name> at <Org>" attributions across all items
        for (const person of activePeopleInFixtures.values()) {
            if (!person.name) continue;
            const inlinePattern = new RegExp(
                `${escapeRegex(person.name)}\\s*(?:\\(([^)\\n]{2,80})\\)|\\bat\\s+([A-Z][^\\n.,;!?]{2,70}))`,
                'g',
            );
            for (const match of combinedText.matchAll(inlinePattern)) {
                const fragment = match[1] ?? match[2] ?? '';
                for (const orgName of findNonOverlappingOrgs(fragment, allOrgNamesSorted)) {
                    const isFormer = /\bformer(?:ly)?\b/i.test(fragment);
                    if (isFormer) {
                        if (!person.endedOrgs.has(orgName)) {
                            errors.push(
                                `Fixture attributes '${person.name}' as formerly at '${orgName}', contradicting generated/relationships`,
                            );
                        }
                    } else if (!person.activeOrgs.has(orgName)) {
                        errors.push(
                            `Fixture attributes '${person.name}' to organization '${orgName}' ('${match[0]}'), ` +
                            `contradicting generated/relationships (active: [${[...person.activeOrgs].join(', ') || 'none'}])`,
                        );
                    }
                }
            }
        }
    }

    // ── RULE 10c — Validate entityResolverTargets against real generated entity metadata ──
    const schemaMap = loadGeneratedEntitySchemaMap(generatedRoot);
    if (schemaMap.size > BUILTIN_ENTITY_FIELDS.size) {
        for (const target of manifest.entityResolverTargets ?? []) {
            const fields = schemaMap.get(target.EntityName);
            if (!fields) {
                errors.push(`manifest.json: entityResolverTarget '${target.EntityName}' does not match any generated entity in generated/*/.mj-sync.json`);
                continue;
            }
            if (!target.DisplayField || !fields.has(target.DisplayField)) {
                errors.push(
                    `manifest.json: entityResolverTarget '${target.EntityName}' DisplayField '${target.DisplayField}' ` +
                    `does not exist on entity (known: ${[...fields].slice(0, 12).join(', ')})`,
                );
            }
            if (target.CodeField && !fields.has(target.CodeField)) {
                errors.push(
                    `manifest.json: entityResolverTarget '${target.EntityName}' CodeField '${target.CodeField}' ` +
                    `does not exist on entity (known: ${[...fields].slice(0, 12).join(', ')})`,
                );
            }
        }
    }

    // ── RULE 10d — Resolve every REQUIRED_T0_ENTITIES token through configured entityResolverTargets ──
    const canonicalRecordsByEntity = loadCanonicalRecordsByEntity(repoRoot);
    validateSemanticMentions(repoRoot, demoMailbox, manifest, canonicalRecordsByEntity, errors);
    if (canonicalRecordsByEntity.size > 0) {
        const t0Resolution = resolveRequiredT0Entities(
            REQUIRED_T0_ENTITIES,
            manifest.entityResolverTargets ?? [],
            canonicalRecordsByEntity,
        );
        errors.push(...t0Resolution.errors);
    }
}

function validateMessagesList(messages, label, seenMsgIds, timestamps, textChunks, allMessages, errors) {
    for (const msg of messages) {
        if (!msg || typeof msg !== 'object') {
            errors.push(`${label}: Message entry must be an object`);
            continue;
        }
        if (!msg.ID || seenMsgIds.has(msg.ID)) errors.push(`${label}: duplicate or missing Message.ID '${msg.ID}'`);
        seenMsgIds.add(msg.ID);
        if (!msg.ThreadID) errors.push(`${label}: Message '${msg.ID}' missing ThreadID`);
        if (msg.Direction !== 'Inbound' && msg.Direction !== 'Outbound') {
            errors.push(`${label}: Message '${msg.ID}' invalid Direction '${msg.Direction}'`);
        }
        if (!msg.From || !msg.To || !Array.isArray(msg.ToRecipients)) {
            errors.push(`${label}: Message '${msg.ID}' missing From/To/ToRecipients`);
        }
        if (typeof msg.IsRead !== 'boolean') {
            errors.push(`${label}: Message '${msg.ID}' IsRead must be boolean`);
        }
        const ms = Date.parse(msg.CreatedAt);
        if (!Number.isFinite(ms)) errors.push(`${label}: Message '${msg.ID}' invalid CreatedAt`);
        else timestamps.push(ms);
        textChunks.push(msg.Subject ?? '', msg.Body ?? '', msg.From ?? '');
        allMessages.push({ label, msg });
    }
}

function validateEventsList(events, label, seenEvtIds, timestamps, textChunks, errors) {
    for (const evt of events) {
        if (!evt || typeof evt !== 'object') {
            errors.push(`${label}: Event entry must be an object`);
            continue;
        }
        if (!evt.ID || seenEvtIds.has(evt.ID)) errors.push(`${label}: duplicate or missing Event.ID '${evt.ID}'`);
        seenEvtIds.add(evt.ID);
        const startMs = Date.parse(evt.StartTime);
        const endMs = Date.parse(evt.EndTime);
        if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
            errors.push(`${label}: Event '${evt.ID}' invalid StartTime/EndTime`);
        } else {
            timestamps.push(startMs);
        }
        if (!evt.Organizer || !Array.isArray(evt.Attendees)) {
            errors.push(`${label}: Event '${evt.ID}' missing Organizer/Attendees`);
        }
        textChunks.push(evt.Subject ?? '', evt.Body ?? '', evt.Organizer ?? '');
    }
}

function validateSlackChannelsList(channels, label, seenSlackChIds, errors) {
    for (const ch of channels) {
        if (!ch || typeof ch !== 'object') {
            errors.push(`${label}: SlackChannel entry must be an object`);
            continue;
        }
        if (!ch.ID || seenSlackChIds.has(ch.ID)) errors.push(`${label}: duplicate or missing SlackChannel.ID '${ch.ID}'`);
        seenSlackChIds.add(ch.ID);
        if (ch.Kind !== 'Channel' && ch.Kind !== 'DM' && ch.Kind !== 'GroupDM') {
            errors.push(`${label}: SlackChannel '${ch.ID}' invalid Kind '${ch.Kind}'`);
        }
        if (!Array.isArray(ch.Participants) || ch.Participants.length === 0) {
            errors.push(`${label}: SlackChannel '${ch.ID}' must list Participants`);
        }
    }
}

function validateSlackMessagesList(messages, label, seenSlackChIds, seenSlackMsgIds, timestamps, textChunks, errors) {
    for (const sm of messages) {
        if (!sm || typeof sm !== 'object') {
            errors.push(`${label}: SlackMessage entry must be an object`);
            continue;
        }
        if (!sm.ID || seenSlackMsgIds.has(sm.ID)) errors.push(`${label}: duplicate or missing SlackMessage.ID '${sm.ID}'`);
        seenSlackMsgIds.add(sm.ID);
        if (!seenSlackChIds.has(sm.ChannelID)) errors.push(`${label}: SlackMessage '${sm.ID}' unknown ChannelID '${sm.ChannelID}'`);
        if (!SLACK_TS_REGEX.test(String(sm.Ts ?? ''))) errors.push(`${label}: SlackMessage '${sm.ID}' invalid numeric Ts '${sm.Ts}'`);
        const ms = Date.parse(sm.CreatedAt);
        if (!Number.isFinite(ms)) errors.push(`${label}: SlackMessage '${sm.ID}' invalid CreatedAt`);
        else timestamps.push(ms);
        textChunks.push(sm.Body ?? '', sm.SenderEmail ?? '');
    }
}

function validateTeamsChatsList(chats, label, seenTeamsChatIds, errors) {
    for (const chat of chats) {
        if (!chat || typeof chat !== 'object') {
            errors.push(`${label}: TeamsChat entry must be an object`);
            continue;
        }
        if (!chat.ID || seenTeamsChatIds.has(chat.ID)) errors.push(`${label}: duplicate or missing TeamsChat.ID '${chat.ID}'`);
        seenTeamsChatIds.add(chat.ID);
        if (chat.ChatType !== 'OneOnOne' && chat.ChatType !== 'Group') {
            errors.push(`${label}: TeamsChat '${chat.ID}' invalid ChatType '${chat.ChatType}'`);
        }
        if (!Array.isArray(chat.Participants) || chat.Participants.length === 0) {
            errors.push(`${label}: TeamsChat '${chat.ID}' must list Participants`);
        }
    }
}

function validateTeamsMessagesList(messages, label, seenTeamsChatIds, seenTeamsMsgIds, timestamps, textChunks, errors) {
    for (const tm of messages) {
        if (!tm || typeof tm !== 'object') {
            errors.push(`${label}: TeamsMessage entry must be an object`);
            continue;
        }
        if (!tm.ID || seenTeamsMsgIds.has(tm.ID)) errors.push(`${label}: duplicate or missing TeamsMessage.ID '${tm.ID}'`);
        seenTeamsMsgIds.add(tm.ID);
        if (!seenTeamsChatIds.has(tm.ChatID)) errors.push(`${label}: TeamsMessage '${tm.ID}' unknown ChatID '${tm.ChatID}'`);
        const ms = Date.parse(tm.CreatedAt);
        if (!Number.isFinite(ms)) errors.push(`${label}: TeamsMessage '${tm.ID}' invalid CreatedAt`);
        else timestamps.push(ms);
        textChunks.push(tm.Body ?? '', tm.SenderEmail ?? '');
    }
}

function validateAppendBundle(bundle, label, ctx, errors) {
    if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
        errors.push(`${label}: append bundle must be a JSON object`);
        return;
    }
    if (bundle.SlackChannels !== undefined) {
        if (!Array.isArray(bundle.SlackChannels)) errors.push(`${label}: SlackChannels must be an array`);
        else validateSlackChannelsList(bundle.SlackChannels, label, ctx.seenSlackChIds, errors);
    }
    if (bundle.TeamsChats !== undefined) {
        if (!Array.isArray(bundle.TeamsChats)) errors.push(`${label}: TeamsChats must be an array`);
        else validateTeamsChatsList(bundle.TeamsChats, label, ctx.seenTeamsChatIds, errors);
    }
    if (bundle.Messages !== undefined) {
        if (!Array.isArray(bundle.Messages)) errors.push(`${label}: Messages must be an array`);
        else validateMessagesList(bundle.Messages, label, ctx.seenMsgIds, ctx.timestamps, ctx.textChunks, ctx.allMessages, errors);
    }
    if (bundle.Events !== undefined) {
        if (!Array.isArray(bundle.Events)) errors.push(`${label}: Events must be an array`);
        else validateEventsList(bundle.Events, label, ctx.seenEvtIds, ctx.timestamps, ctx.textChunks, errors);
    }
    if (bundle.SlackMessages !== undefined) {
        if (!Array.isArray(bundle.SlackMessages)) errors.push(`${label}: SlackMessages must be an array`);
        else validateSlackMessagesList(bundle.SlackMessages, label, ctx.seenSlackChIds, ctx.seenSlackMsgIds, ctx.timestamps, ctx.textChunks, errors);
    }
    if (bundle.TeamsMessages !== undefined) {
        if (!Array.isArray(bundle.TeamsMessages)) errors.push(`${label}: TeamsMessages must be an array`);
        else validateTeamsMessagesList(bundle.TeamsMessages, label, ctx.seenTeamsChatIds, ctx.seenTeamsMsgIds, ctx.timestamps, ctx.textChunks, errors);
    }
}

function validateMailboxSchema(state, label, inboxDir, errors) {
    if (!state || typeof state !== 'object') {
        errors.push(`${label}: root must be an object`);
        return { timestamps: [], allText: '', allMessages: [], appendedBundleCount: 0, appendFiles: [] };
    }
    if (typeof state.Mailbox !== 'string' || !state.Mailbox.includes('@')) {
        errors.push(`${label}: missing valid Mailbox address`);
    }
    if (!Number.isFinite(Date.parse(state.SeededAt))) {
        errors.push(`${label}: invalid SeededAt timestamp`);
    }

    const ctx = {
        timestamps: [],
        textChunks: [],
        allMessages: [],
        seenMsgIds: new Set(),
        seenEvtIds: new Set(),
        seenSlackChIds: new Set(),
        seenSlackMsgIds: new Set(),
        seenTeamsChatIds: new Set(),
        seenTeamsMsgIds: new Set(),
    };

    // ── RULE 1 — Email messages ──
    if (!Array.isArray(state.Messages) || state.Messages.length === 0) {
        errors.push(`${label}: Messages must be a non-empty array`);
    } else {
        validateMessagesList(state.Messages, label, ctx.seenMsgIds, ctx.timestamps, ctx.textChunks, ctx.allMessages, errors);
    }

    // ── RULE 2 — Calendar events ──
    if (!Array.isArray(state.Events) || state.Events.length === 0) {
        errors.push(`${label}: Events must be a non-empty array`);
    } else {
        validateEventsList(state.Events, label, ctx.seenEvtIds, ctx.timestamps, ctx.textChunks, errors);
    }

    // ── RULE 3 — Slack channels & messages ──
    if (!Array.isArray(state.SlackChannels) || state.SlackChannels.length === 0) {
        errors.push(`${label}: SlackChannels must be a non-empty array`);
    } else {
        validateSlackChannelsList(state.SlackChannels, label, ctx.seenSlackChIds, errors);
    }
    if (!Array.isArray(state.SlackMessages) || state.SlackMessages.length === 0) {
        errors.push(`${label}: SlackMessages must be a non-empty array`);
    } else {
        validateSlackMessagesList(state.SlackMessages, label, ctx.seenSlackChIds, ctx.seenSlackMsgIds, ctx.timestamps, ctx.textChunks, errors);
    }

    // ── RULE 4 — Teams chats & messages ──
    if (!Array.isArray(state.TeamsChats) || state.TeamsChats.length === 0) {
        errors.push(`${label}: TeamsChats must be a non-empty array`);
    } else {
        validateTeamsChatsList(state.TeamsChats, label, ctx.seenTeamsChatIds, errors);
    }
    if (!Array.isArray(state.TeamsMessages) || state.TeamsMessages.length === 0) {
        errors.push(`${label}: TeamsMessages must be a non-empty array`);
    } else {
        validateTeamsMessagesList(state.TeamsMessages, label, ctx.seenTeamsChatIds, ctx.seenTeamsMsgIds, ctx.timestamps, ctx.textChunks, errors);
    }

    // ── RULE 4b — Validate committed append-only `.chunks/*.json` and `.append.ndjson` against base ──
    const baseName = label.toLowerCase().endsWith('.json') ? label.slice(0, -5) : label;
    const chunksDir = path.join(inboxDir, `${baseName}.chunks`);
    const ndjsonPath = path.join(inboxDir, `${baseName}.append.ndjson`);
    const appendFiles = [];
    let appendedBundleCount = 0;

    if (fs.existsSync(chunksDir) && fs.statSync(chunksDir).isDirectory()) {
        const chunkEntries = fs
            .readdirSync(chunksDir)
            .filter((f) => f.endsWith('.json') && !f.startsWith('.'))
            .sort();
        for (const chunkFile of chunkEntries) {
            const fullPath = path.join(chunksDir, chunkFile);
            const relLabel = `${baseName}.chunks/${chunkFile}`;
            appendFiles.push({ relLabel, fullPath });
            const parsed = readJson(fullPath, errors);
            if (parsed != null) {
                validateAppendBundle(parsed, relLabel, ctx, errors);
                appendedBundleCount++;
            }
        }
    }

    if (fs.existsSync(ndjsonPath) && fs.statSync(ndjsonPath).isFile()) {
        const relLabel = `${baseName}.append.ndjson`;
        appendFiles.push({ relLabel, fullPath: ndjsonPath });
        const rawLines = fs.readFileSync(ndjsonPath, 'utf8').split(/\r?\n/);
        for (let i = 0; i < rawLines.length; i++) {
            const line = rawLines[i].trim();
            if (!line) continue;
            const lineLabel = `${relLabel}:L${i + 1}`;
            let parsed;
            try {
                parsed = JSON.parse(line);
            } catch (err) {
                errors.push(`Invalid JSON in ${lineLabel}: ${err instanceof Error ? err.message : String(err)}`);
                continue;
            }
            validateAppendBundle(parsed, lineLabel, ctx, errors);
            appendedBundleCount++;
        }
    }

    return {
        timestamps: ctx.timestamps,
        allText: ctx.textChunks.join('\n'),
        allMessages: ctx.allMessages,
        appendedBundleCount,
        appendFiles,
    };
}

/**
 * Validate the entire `data/inbox/` Unified Inbox fixture bundle inside `repoRoot`.
 * Returns `{ ok, errors, summary }`.
 */
export function validateInboxDemoDataset(repoRoot = DEFAULT_REPO_ROOT) {
    const errors = [];
    const inboxDir = path.join(repoRoot, 'data', 'inbox');

    if (!fs.existsSync(inboxDir)) {
        return { ok: false, errors: [`Missing inbox fixture directory: ${inboxDir}`], summary: null };
    }

    const manifest = readJson(path.join(inboxDir, 'manifest.json'), errors);
    const collabWiring = readJson(path.join(inboxDir, 'collaboration-wiring.json'), errors);
    const demoMailbox = readJson(path.join(inboxDir, 'demo.user@morecheese.org.json'), errors);
    const membersMailbox = readJson(path.join(inboxDir, 'members@morecheese.org.json'), errors);

    if (errors.length > 0) {
        return { ok: false, errors, summary: null };
    }

    // ── RULE 5 — Multi-source schema conformance (base + committed .chunks/*.json + .append.ndjson) ──
    const demoScan = validateMailboxSchema(demoMailbox, 'demo.user@morecheese.org.json', inboxDir, errors);
    const membersScan = validateMailboxSchema(membersMailbox, 'members@morecheese.org.json', inboxDir, errors);

    // ── RULE 6 — Temporal coverage >= 4 months ──
    const allTimestamps = [...demoScan.timestamps, ...membersScan.timestamps];
    const minMs = Math.min(...allTimestamps);
    const maxMs = Math.max(...allTimestamps);
    const spanMs = maxMs - minMs;
    if (!Number.isFinite(spanMs) || spanMs < FOUR_MONTHS_MS) {
        errors.push(`Temporal coverage must be >= 4 months (120 days), got ${Math.round(spanMs / 86400000)} days`);
    }

    // ── RULE 7 — Demo storyline & executive feature checks ──
    const hasExternalMessage = demoMailbox.Messages.some(
        (m) => !String(m.From).endsWith('@morecheese.org') && !String(m.From).endsWith('@morecheese.example'),
    );
    if (!hasExternalMessage) {
        errors.push('demo.user@morecheese.org.json: missing external audience email thread');
    }

    const hasPdfAttachment = demoMailbox.Messages.some((m) =>
        Array.isArray(m.Attachments) &&
        m.Attachments.some((a) => a.ContentType === 'application/pdf' && typeof a.ContentBase64 === 'string' && a.ContentBase64.startsWith('JVBERi0')),
    );
    if (!hasPdfAttachment) {
        errors.push('demo.user@morecheese.org.json: missing AV-clean PDF attachment on Henri Dubois sponsorship thread');
    }

    const hasConfidentialRedactionTrigger = demoMailbox.Messages.some(
        (m) =>
            /\b(?:strictly confidential|do not distribute|attorney-client privileged)\b/i.test(m.Body ?? '') &&
            /\b\d{3}-\d{2}-\d{4}\b/.test(m.Body ?? ''),
    );
    if (!hasConfidentialRedactionTrigger) {
        errors.push('demo.user@morecheese.org.json: missing internal confidential thread triggering Pre-Flight Scan + Click-to-Redact');
    }

    const busyChannel = (demoMailbox.SlackChannels ?? []).find((c) => c.IsBusy === true);
    if (!busyChannel) {
        errors.push('demo.user@morecheese.org.json: missing busy Slack channel (IsBusy: true)');
    } else {
        const busyCount = (demoMailbox.SlackMessages ?? []).filter((m) => m.ChannelID === busyChannel.ID).length;
        if (busyCount < 14) {
            errors.push(`demo.user@morecheese.org.json: busy Slack channel '${busyChannel.Name}' needs >= 14 messages, found ${busyCount}`);
        }
    }

    const conflictEvents = (demoMailbox.Events ?? []).filter(
        (e) => Array.isArray(e.ConflictsWithEventIDs) && e.ConflictsWithEventIDs.length > 0,
    );
    if (conflictEvents.length < 2) {
        errors.push('demo.user@morecheese.org.json: missing paired calendar scheduling conflict (ConflictsWithEventIDs)');
    } else {
        const eventById = new Map(demoMailbox.Events.map((e) => [e.ID, e]));
        const first = conflictEvents[0];
        const partner = eventById.get(first.ConflictsWithEventIDs[0]);
        if (!partner) {
            errors.push(`demo.user@morecheese.org.json: conflict target '${first.ConflictsWithEventIDs[0]}' not found`);
        } else {
            const overlaps = Date.parse(first.StartTime) < Date.parse(partner.EndTime) && Date.parse(partner.StartTime) < Date.parse(first.EndTime);
            if (!overlaps) {
                errors.push('demo.user@morecheese.org.json: conflicting calendar events do not overlap in time');
            }
        }
    }

    // ── RULE 8 — T0 Entity Self-Linking alignment & canonical cross-checks ──
    const combinedText = `${demoScan.allText}\n${membersScan.allText}`;
    for (const entry of REQUIRED_T0_ENTITIES) {
        if (!combinedText.includes(entry.text)) {
            errors.push(`Missing required T0 entity-linkable token in fixture bundle: '${entry.text}'`);
        }
        if (!entry.text.toLowerCase().includes(entry.canonicalMatch.toLowerCase())) {
            errors.push(`T0 entity entry '${entry.text}' does not contain its canonicalMatch '${entry.canonicalMatch}'`);
        }
    }
    validateCanonicalCrossChecks(
        repoRoot,
        [...demoScan.allMessages, ...membersScan.allMessages],
        combinedText,
        manifest,
        demoMailbox,
        errors,
    );

    // ── RULE 9 — Cross-check heroes.json, staff.json, and spaces.plan.json when present ──
    const heroesPath = path.join(repoRoot, 'data', 'ruleset', 'heroes.json');
    if (fs.existsSync(heroesPath)) {
        const heroes = JSON.parse(fs.readFileSync(heroesPath, 'utf8')).heroes ?? [];
        const heroEmails = new Set(heroes.map((h) => String(h.businessKeys?.Email ?? '').toLowerCase()));
        for (const requiredEmail of [
            'henri.dubois.000107@lakemail.example',
            'elena.rodriguez.000101@lakemail.example',
            'marcus.chen.000102@quillpost.example',
            'danielle.okafor.000103@mailhaven.example',
        ]) {
            if (!heroEmails.has(requiredEmail)) {
                errors.push(`Hero email '${requiredEmail}' not found in data/ruleset/heroes.json`);
            }
        }
    }

    const staffPath = path.join(repoRoot, 'data', 'spaces', 'staff.json');
    if (fs.existsSync(staffPath)) {
        const staff = JSON.parse(fs.readFileSync(staffPath, 'utf8')).staff ?? [];
        for (const member of staff) {
            const email = String(member.email ?? '').toLowerCase();
            if (!combinedText.toLowerCase().includes(email)) {
                errors.push(`Staff member email '${email}' from staff.json is not represented in data/inbox/`);
            }
        }
    }

    const spacesPlanPath = path.join(repoRoot, 'data', 'spaces', 'spaces.plan.json');
    const planSpaceMap = new Map();
    if (fs.existsSync(spacesPlanPath)) {
        const spacesPlan = JSON.parse(fs.readFileSync(spacesPlanPath, 'utf8'));
        for (const s of spacesPlan.spaces ?? []) {
            planSpaceMap.set(String(s.id).toUpperCase(), s.name);
        }
    }

    const wiredSpaces = Array.isArray(collabWiring.spaces) ? collabWiring.spaces : [];
    const wiredIds = new Set(wiredSpaces.map((s) => String(s.spaceId).toUpperCase()));
    for (const reqSpace of REQUIRED_COLLAB_SPACES) {
        if (!wiredIds.has(reqSpace.id.toUpperCase())) {
            errors.push(`collaboration-wiring.json: missing required SpaceID '${reqSpace.id}' (${reqSpace.name})`);
        }
        if (planSpaceMap.size > 0 && planSpaceMap.get(reqSpace.id.toUpperCase()) !== reqSpace.name) {
            errors.push(`SpaceID '${reqSpace.id}' mismatch against data/spaces/spaces.plan.json`);
        }
    }
    if (collabWiring.cachePolicy !== 'NoCache' || collabWiring.bodyDuplication !== false) {
        errors.push('collaboration-wiring.json: must enforce CachePolicy="NoCache" and bodyDuplication=false');
    }

    // ── RULE 10 — Manifest accounts, categories, deterministic rules, and resolver targets ──
    const accounts = Array.isArray(manifest.accounts) ? manifest.accounts : [];
    if (accounts.length < 3) {
        errors.push('manifest.json: must declare personal, shared member, and MJCollaboration accounts');
    }
    const collabAcc = accounts.find((a) => a.driverClass === 'MJCollaboration');
    if (!collabAcc) {
        errors.push('manifest.json: missing MJCollaboration account declaration');
    } else if (collabAcc.syncPolicy && 'SpaceIDs' in collabAcc.syncPolicy) {
        errors.push('manifest.json: MJCollaboration syncPolicy must not declare unsupported SpaceIDs');
    }

    const sharedAcc = accounts.find((a) => a.accountScope === 'Org Shared');
    const presenterUserId = manifest.presenter?.userId;
    if (!sharedAcc) {
        errors.push('manifest.json: missing Org Shared Member Inbox account declaration');
    } else if (presenterUserId) {
        const authUsers = Array.isArray(sharedAcc.syncPolicy?.AuthorizedUserIDs)
            ? sharedAcc.syncPolicy.AuthorizedUserIDs
            : [];
        const authRoles = Array.isArray(sharedAcc.syncPolicy?.AuthorizedRoleIDs)
            ? sharedAcc.syncPolicy.AuthorizedRoleIDs
            : [];
        const presenterGranted = authUsers.some(
            (id) => String(id).trim().toUpperCase() === String(presenterUserId).trim().toUpperCase(),
        );
        if (!presenterGranted && authRoles.length === 0) {
            errors.push(
                `manifest.json: Org Shared account '${sharedAcc.addressOrHandle}' must authorize presenter '${presenterUserId}' via syncPolicy.AuthorizedUserIDs or AuthorizedRoleIDs`,
            );
        }
    }

    const categories = Array.isArray(manifest.inboxCategories) ? manifest.inboxCategories : [];
    const categoryNames = new Set(categories.map((c) => String(c.name ?? '').toLowerCase()).filter(Boolean));
    if (categories.length < 4) {
        errors.push('manifest.json: must declare at least 4 org-level inboxCategories for deterministic rule actions');
    }

    const rules = Array.isArray(manifest.inboxRules) ? manifest.inboxRules : [];
    if (rules.length < 4) {
        errors.push('manifest.json: must declare at least 4 deterministic ICF Inbox Rules');
    } else {
        for (const rule of rules) {
            if (rule.scope === 'User' && !rule.ownerUserId) {
                errors.push(`manifest.json: User-scoped rule '${rule.name}' must declare ownerUserId`);
            }
            const catName = rule.actions?.CategoryName;
            if (catName && !categoryNames.has(String(catName).toLowerCase())) {
                errors.push(`manifest.json: rule '${rule.name}' references unseeded CategoryName '${catName}'`);
            }
        }
    }

    const resolverTargets = Array.isArray(manifest.entityResolverTargets) ? manifest.entityResolverTargets : [];
    if (resolverTargets.length === 0) {
        errors.push('manifest.json: entityResolverTargets must be a non-empty array');
    } else {
        for (const target of resolverTargets) {
            if (target.EntityName === 'MJ_BizApps_Orders: Orders' || target.EntityName === 'MJ_BizApps_Common: Courses') {
                errors.push(`manifest.json: broken legacy entityResolverTarget '${target.EntityName}'`);
            }
            if (target.EntityName === 'MJ_BizApps_Common: People' && target.DisplayField === 'FullName') {
                errors.push("manifest.json: 'MJ_BizApps_Common: People' must use DisplayField='DisplayName' (not 'FullName')");
            }
        }
        const hasOrderHeaderTarget = resolverTargets.some(
            (t) => t.EntityName === 'MJ_BizApps_Orders: Order Headers' && t.CodeField === 'OrderNumber',
        );
        if (!hasOrderHeaderTarget) {
            errors.push("manifest.json: entityResolverTargets must include 'MJ_BizApps_Orders: Order Headers' with CodeField='OrderNumber'");
        }
    }

    // ── RULE 11 — Zero real secrets/tokens (base fixtures + committed .chunks/.append.ndjson) ──
    const filesToScan = [
        ...[
            'manifest.json',
            'collaboration-wiring.json',
            'demo.user@morecheese.org.json',
            'members@morecheese.org.json',
        ].map((fileName) => ({ relLabel: fileName, fullPath: path.join(inboxDir, fileName) })),
        ...demoScan.appendFiles,
        ...membersScan.appendFiles,
    ];
    for (const { relLabel, fullPath } of filesToScan) {
        const content = fs.readFileSync(fullPath, 'utf8');
        for (const pat of SECRET_PATTERNS) {
            if (pat.regex.test(content)) {
                errors.push(`Potential real secret detected (${pat.name}) in data/inbox/${relLabel}`);
            }
        }
    }

    return {
        ok: errors.length === 0,
        errors,
        summary: {
            demoCounts: {
                Email: demoMailbox.Messages.length,
                Calendar: demoMailbox.Events.length,
                SlackChannels: demoMailbox.SlackChannels.length,
                SlackMessages: demoMailbox.SlackMessages.length,
                TeamsChats: demoMailbox.TeamsChats.length,
                TeamsMessages: demoMailbox.TeamsMessages.length,
            },
            membersCounts: {
                Email: membersMailbox.Messages.length,
                Calendar: membersMailbox.Events.length,
                SlackChannels: membersMailbox.SlackChannels.length,
                SlackMessages: membersMailbox.SlackMessages.length,
                TeamsChats: membersMailbox.TeamsChats.length,
                TeamsMessages: membersMailbox.TeamsMessages.length,
            },
            appendedBundles: {
                demo: demoScan.appendedBundleCount,
                members: membersScan.appendedBundleCount,
            },
            collaborationSpaces: wiredSpaces.length,
            inboxCategories: categories.length,
            inboxRules: rules.length,
            resolverTargets: resolverTargets.length,
            spanDays: Math.round(spanMs / 86400000),
            earliestIso: new Date(minMs).toISOString(),
            latestIso: new Date(maxMs).toISOString(),
        },
    };
}

function main(argv) {
    const repoRoot = argv[0] ? path.resolve(argv[0]) : DEFAULT_REPO_ROOT;
    const result = validateInboxDemoDataset(repoRoot);
    if (!result.ok) {
        console.error(`❌ Unified Inbox demo dataset validation failed (${result.errors.length} error(s)):`);
        for (const err of result.errors) {
            console.error(`   - ${err}`);
        }
        return 1;
    }
    const s = result.summary;
    console.log(
        `✅ Unified Inbox demo dataset valid — span ${s.spanDays} days (${s.earliestIso.slice(0, 10)} → ${s.latestIso.slice(0, 10)}), ` +
        `demo [Email:${s.demoCounts.Email} Cal:${s.demoCounts.Calendar} Slack:${s.demoCounts.SlackMessages} Teams:${s.demoCounts.TeamsMessages}], ` +
        `members [Email:${s.membersCounts.Email} Cal:${s.membersCounts.Calendar} Slack:${s.membersCounts.SlackMessages} Teams:${s.membersCounts.TeamsMessages}], ` +
        `CollabSpaces:${s.collaborationSpaces}, Categories:${s.inboxCategories}, Rules:${s.inboxRules}, ResolverTargets:${s.resolverTargets}.`,
    );
    return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
    process.exitCode = main(process.argv.slice(2));
}

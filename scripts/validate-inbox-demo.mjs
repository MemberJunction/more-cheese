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

const REQUIRED_T0_ENTITIES = [
    'Henri Dubois',
    'henri.dubois.000107@lakemail.example',
    'Elena Rodriguez',
    'elena.rodriguez.000101@lakemail.example',
    'Marcus Chen',
    'marcus.chen.000102@quillpost.example',
    'Danielle Okafor',
    'danielle.okafor.000103@mailhaven.example',
    'Fromagerie Saint-Clair',
    'Fromagerie Saint-Rémille',
    'Crowfeather Creamery',
    "Mongers' Row",
    'World Cheese Cup 2026',
    'ORDER-44821',
    'Renewal #R-904',
];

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
        if (!entry.isDirectory()) continue;
        const dirPath = path.join(generatedRoot, entry.name);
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

function validateCanonicalCrossChecks(repoRoot, demoMailbox, membersMailbox, combinedText, manifest, errors) {
    const generatedRoot = path.join(repoRoot, 'generated');
    if (!fs.existsSync(generatedRoot)) return;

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
        const allMessages = [
            ...(demoMailbox.Messages ?? []).map((m) => ({ label: 'demo.user@morecheese.org.json', msg: m })),
            ...(membersMailbox.Messages ?? []).map((m) => ({ label: 'members@morecheese.org.json', msg: m })),
        ];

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
}

function validateMailboxSchema(state, label, errors) {
    if (!state || typeof state !== 'object') {
        errors.push(`${label}: root must be an object`);
        return { timestamps: [], allText: '' };
    }
    if (typeof state.Mailbox !== 'string' || !state.Mailbox.includes('@')) {
        errors.push(`${label}: missing valid Mailbox address`);
    }
    if (!Number.isFinite(Date.parse(state.SeededAt))) {
        errors.push(`${label}: invalid SeededAt timestamp`);
    }

    const timestamps = [];
    const textChunks = [];
    const seenMsgIds = new Set();
    const seenEvtIds = new Set();
    const seenSlackChIds = new Set();
    const seenSlackMsgIds = new Set();
    const seenTeamsChatIds = new Set();
    const seenTeamsMsgIds = new Set();

    // ── RULE 1 — Email messages ──
    if (!Array.isArray(state.Messages) || state.Messages.length === 0) {
        errors.push(`${label}: Messages must be a non-empty array`);
    } else {
        for (const msg of state.Messages) {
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
        }
    }

    // ── RULE 2 — Calendar events ──
    if (!Array.isArray(state.Events) || state.Events.length === 0) {
        errors.push(`${label}: Events must be a non-empty array`);
    } else {
        for (const evt of state.Events) {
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

    // ── RULE 3 — Slack channels & messages ──
    if (!Array.isArray(state.SlackChannels) || state.SlackChannels.length === 0) {
        errors.push(`${label}: SlackChannels must be a non-empty array`);
    } else {
        for (const ch of state.SlackChannels) {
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
    if (!Array.isArray(state.SlackMessages) || state.SlackMessages.length === 0) {
        errors.push(`${label}: SlackMessages must be a non-empty array`);
    } else {
        for (const sm of state.SlackMessages) {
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

    // ── RULE 4 — Teams chats & messages ──
    if (!Array.isArray(state.TeamsChats) || state.TeamsChats.length === 0) {
        errors.push(`${label}: TeamsChats must be a non-empty array`);
    } else {
        for (const chat of state.TeamsChats) {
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
    if (!Array.isArray(state.TeamsMessages) || state.TeamsMessages.length === 0) {
        errors.push(`${label}: TeamsMessages must be a non-empty array`);
    } else {
        for (const tm of state.TeamsMessages) {
            if (!tm.ID || seenTeamsMsgIds.has(tm.ID)) errors.push(`${label}: duplicate or missing TeamsMessage.ID '${tm.ID}'`);
            seenTeamsMsgIds.add(tm.ID);
            if (!seenTeamsChatIds.has(tm.ChatID)) errors.push(`${label}: TeamsMessage '${tm.ID}' unknown ChatID '${tm.ChatID}'`);
            const ms = Date.parse(tm.CreatedAt);
            if (!Number.isFinite(ms)) errors.push(`${label}: TeamsMessage '${tm.ID}' invalid CreatedAt`);
            else timestamps.push(ms);
            textChunks.push(tm.Body ?? '', tm.SenderEmail ?? '');
        }
    }

    return { timestamps, allText: textChunks.join('\n') };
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

    // ── RULE 5 — Multi-source schema conformance ──
    const demoScan = validateMailboxSchema(demoMailbox, 'demo.user@morecheese.org.json', errors);
    const membersScan = validateMailboxSchema(membersMailbox, 'members@morecheese.org.json', errors);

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
    for (const token of REQUIRED_T0_ENTITIES) {
        if (!combinedText.includes(token)) {
            errors.push(`Missing required T0 entity-linkable token in fixture bundle: '${token}'`);
        }
    }
    validateCanonicalCrossChecks(repoRoot, demoMailbox, membersMailbox, combinedText, manifest, errors);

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

    // ── RULE 11 — Zero real secrets/tokens ──
    const rawFiles = [
        'manifest.json',
        'collaboration-wiring.json',
        'demo.user@morecheese.org.json',
        'members@morecheese.org.json',
    ];
    for (const fileName of rawFiles) {
        const content = fs.readFileSync(path.join(inboxDir, fileName), 'utf8');
        for (const pat of SECRET_PATTERNS) {
            if (pat.regex.test(content)) {
                errors.push(`Potential real secret detected (${pat.name}) in data/inbox/${fileName}`);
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

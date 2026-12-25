#!/usr/bin/env node
/**
 * load-inbox.mjs — idempotent seeder for More Cheese's Multi-Source Unified Inbox demo.
 *
 * Why this exists. A freshly built More Cheese demo database (`scripts/build-demo-db.sh`)
 * ships MJ's Unified Inbox schema with `LocalJsonMultiSource` disabled by default, empty
 * `InternalDomains`, only `MJ: Users` in `DeterministicT0`, no ICF categories/rules, no
 * connected accounts for the presenter, and presenter Space seats on only a subset of the
 * 5 canonical `bizapps-collaboration` Spaces. Furthermore, `MJCollaborationInboxProvider`
 * discovers conversations strictly via conversation ownership and approved `MJ: Resource
 * Permissions` rows (never `SyncPolicyJSON.SpaceIDs`).
 *
 * This script uses MJ Entity Objects (`Metadata.GetEntityObject` / `RunView`) to idempotently:
 *   1. Activate `LocalJsonMultiSource` and `MJCollaboration` in `MJ: Inbox Channel Types`.
 *   2. Add `morecheese.org` & `morecheese.example` to `Organization Default Policy` InternalDomains.
 *   3. Create the 4 org-level ICF `MJ: Inbox Categories` (`Key Sponsors`, `Member Services`,
 *      `Events & Competition`, `Newsletters`) so `FindCategoryByName` resolves every rule.
 *   4. Update `DeterministicT0` (`MJ: Inbox Entity Resolvers.ConfigurationJSON`) with all
 *      canonical ICF entity targets (`MJ_BizApps_Common: People` using `DisplayName`,
 *      `MJ_BizApps_Orders: Order Headers`, `MoreCheese: Courses`, `MoreCheese: Member Profiles`, etc.).
 *   5. Ensure canonical headline records (`Fromagerie Saint-Clair`, Henri Dubois relationship,
 *      `ORDER-44821`, and `R-904`) exist in the DB even when `build-demo-db.sh` excludes bulk orders.
 *   6. Create the 3 `MJ: Inbox Accounts` (Personal LocalJsonMultiSource, Org Shared `members@`,
 *      and Native Virtual `MJCollaboration` without dead `SpaceIDs`) and 4 `MJ: Inbox Rules`
 *      for `demo.user@morecheese.org` and any `--presenter` email.
 *   7. Confirm presenter membership on all 5 canonical `bizapps-collaboration` Spaces and ensure
 *      approved `MJ: Resource Permissions` on each Space's `MJ: Conversations` so
 *      `MJCollaborationInboxProvider` streams all 5 Spaces alongside Email, Calendar, Slack, Teams.
 *   8. Export `MJ_MOCK_COMM_DIR` to the resolved fixture directory (and optionally run initial sync).
 *
 * Usage:
 *   node scripts/load-inbox.mjs --mj ../MJ
 *   node scripts/load-inbox.mjs --mj ../MJ --presenter you@morecheese.org
 *   node scripts/load-inbox.mjs --dry-run
 *
 * Plain Node, stdlib only at import time (no DB required for `--dry-run` or spec tests).
 * New here; follows `scripts/load-spaces.mjs` & `scripts/load-community.mjs`.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

export const DEFAULT_FIXTURE_DIR = path.join(REPO_ROOT, 'data', 'inbox');
export const DEFAULT_PRESENTER = 'demo.user@morecheese.org';
export const CONVERSATIONS_RESOURCE_TYPE_ID = '81D4BC3D-9FEB-EF11-B01A-286B35C04427';
export const DETERMINISTIC_T0_RESOLVER_ID = 'CDAC2EB0-2902-42BA-9E94-3D1D16977232';
export const ORG_DEFAULT_GOVERNANCE_POLICY_ID = 'F869AF02-5AFB-4DA7-8BB2-CFBF878C6A58';

const INBOX_NAMESPACE = '9e4c7a12-5b88-4f3d-a107-5a19c7a1b000';

export const ENTITY = Object.freeze({
    channelTypes: 'MJ: Inbox Channel Types',
    accounts: 'MJ: Inbox Accounts',
    categories: 'MJ: Inbox Categories',
    rules: 'MJ: Inbox Rules',
    resolvers: 'MJ: Inbox Entity Resolvers',
    governancePolicies: 'MJ: Inbox Governance Policies',
    resourcePermissions: 'MJ: Resource Permissions',
    users: 'MJ: Users',
    spaces: 'MJ_BizApps_Collaboration: Spaces',
    spaceMembers: 'MJ_BizApps_Collaboration: Space Members',
    spaceRoleTypes: 'MJ_BizApps_Collaboration: Space Role Types',
    spaceChats: 'MJ_BizApps_Collaboration: Space Chats',
    organizations: 'MJ_BizApps_Common: Organizations',
    relationships: 'MJ_BizApps_Common: Relationships',
    orderHeaders: 'MJ_BizApps_Orders: Order Headers',
    orderLines: 'MJ_BizApps_Orders: Order Lines',
});

export function escapeSqlLiteral(val) {
    return String(val ?? '').replace(/'/g, "''");
}

export function uuidsEqual(a, b) {
    return String(a ?? '').trim().toUpperCase() === String(b ?? '').trim().toUpperCase();
}

export function deterministicUuid(name) {
    const nsBytes = Buffer.from(INBOX_NAMESPACE.replace(/-/g, ''), 'hex');
    const hash = crypto.createHash('sha1').update(nsBytes).update(String(name)).digest();
    hash[6] = (hash[6] & 0x0f) | 0x50;
    hash[8] = (hash[8] & 0x3f) | 0x80;
    const hex = hash.subarray(0, 16).toString('hex').toUpperCase();
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function parseArgs(argv) {
    const out = {
        mj: process.env.MJ_DIR ?? null,
        fixtureDir: process.env.MORE_CHEESE_INBOX_FIXTURE_DIR ?? DEFAULT_FIXTURE_DIR,
        presenters: [],
        dryRun: false,
        sync: false,
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--mj') out.mj = argv[++i];
        else if (arg.startsWith('--mj=')) out.mj = arg.slice('--mj='.length);
        else if (arg === '--fixture-dir') out.fixtureDir = argv[++i];
        else if (arg.startsWith('--fixture-dir=')) out.fixtureDir = arg.slice('--fixture-dir='.length);
        else if (arg === '--presenter') {
            const next = argv[++i];
            if (!next) throw new Error('--presenter requires an email address');
            out.presenters.push(next.trim().toLowerCase());
        } else if (arg.startsWith('--presenter=')) {
            const val = arg.slice('--presenter='.length).trim().toLowerCase();
            if (!val) throw new Error('--presenter requires an email address');
            out.presenters.push(val);
        } else if (arg === '--dry-run') out.dryRun = true;
        else if (arg === '--sync') out.sync = true;
        else throw new Error(`Unknown argument: ${arg}`);
    }
    if (!out.dryRun && !out.mj) {
        throw new Error('--mj <path to MJ repo with mj.config.cjs> is required (or pass --dry-run / set MJ_DIR)');
    }
    if (out.mj) out.mj = path.resolve(out.mj);
    out.fixtureDir = path.resolve(out.fixtureDir);
    if (out.presenters.length === 0) {
        out.presenters = [DEFAULT_PRESENTER];
    } else if (!out.presenters.includes(DEFAULT_PRESENTER)) {
        out.presenters.unshift(DEFAULT_PRESENTER);
    }
    return out;
}

/**
 * Load and validate `manifest.json` + `collaboration-wiring.json` from `fixtureDir`.
 */
export function loadInboxSeedPlan(fixtureDir = DEFAULT_FIXTURE_DIR) {
    const resolvedDir = path.resolve(fixtureDir);
    const manifestPath = path.join(resolvedDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
        throw new Error(`Missing inbox manifest at ${manifestPath}`);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const wiringPath = path.join(resolvedDir, manifest.collaborationWiringFile ?? 'collaboration-wiring.json');
    if (!fs.existsSync(wiringPath)) {
        throw new Error(`Missing collaboration wiring at ${wiringPath}`);
    }
    const wiring = JSON.parse(fs.readFileSync(wiringPath, 'utf8'));

    if (!Array.isArray(manifest.accounts) || manifest.accounts.length < 3) {
        throw new Error('manifest.json must declare at least 3 connected accounts');
    }
    if (!Array.isArray(manifest.inboxCategories) || manifest.inboxCategories.length < 4) {
        throw new Error('manifest.json must declare at least 4 org inboxCategories');
    }
    if (!Array.isArray(manifest.inboxRules) || manifest.inboxRules.length < 4) {
        throw new Error('manifest.json must declare at least 4 deterministic inboxRules');
    }
    if (!Array.isArray(manifest.entityResolverTargets) || manifest.entityResolverTargets.length < 7) {
        throw new Error('manifest.json must declare canonical entityResolverTargets');
    }
    if (!Array.isArray(wiring.spaces) || wiring.spaces.length < 5) {
        throw new Error('collaboration-wiring.json must declare all 5 canonical Collaboration Spaces');
    }

    // Verify no dead SpaceIDs in MJCollaboration SyncPolicy
    const collabAcc = manifest.accounts.find((a) => a.driverClass === 'MJCollaboration');
    if (collabAcc?.syncPolicy && 'SpaceIDs' in collabAcc.syncPolicy) {
        throw new Error('MJCollaboration account syncPolicy must not declare unsupported SpaceIDs');
    }

    return {
        fixtureDir: resolvedDir,
        manifest,
        wiring,
    };
}

/**
 * Build the deterministic operation summary for `plan` and `presenters` (pure, zero DB).
 */
export function buildSeedOperations(plan, presenters = [DEFAULT_PRESENTER]) {
    const { manifest, wiring } = plan;
    const normalizedPresenters = [...new Set(presenters.map((p) => String(p).trim().toLowerCase()).filter(Boolean))];
    const templateEmail = String(manifest.presenter?.email ?? DEFAULT_PRESENTER).toLowerCase();

    const accounts = [];
    for (const acc of manifest.accounts) {
        if (acc.accountScope === 'Org Shared') {
            accounts.push({
                id: acc.id,
                channelTypeId: acc.channelTypeId,
                driverClass: acc.driverClass,
                accountScope: acc.accountScope,
                presenterEmail: null,
                displayLabel: acc.displayLabel,
                addressOrHandle: acc.addressOrHandle,
                syncPolicyJson: JSON.stringify(acc.syncPolicy ?? {}),
            });
            continue;
        }
        for (const presenterEmail of normalizedPresenters) {
            const isTemplate = presenterEmail === templateEmail;
            accounts.push({
                id: isTemplate ? acc.id : deterministicUuid(`inbox-account:${acc.driverClass}:${acc.accountScope}:${presenterEmail}`),
                channelTypeId: acc.channelTypeId,
                driverClass: acc.driverClass,
                accountScope: acc.accountScope,
                presenterEmail,
                displayLabel: acc.displayLabel,
                // Personal LocalJsonMultiSource reads demo.user@morecheese.org.json via SyncPolicy.FixtureFile;
                // Native Virtual MJCollaboration binds to the presenter's own MJ User email.
                addressOrHandle: acc.driverClass === 'MJCollaboration' ? presenterEmail : acc.addressOrHandle,
                syncPolicyJson: JSON.stringify(acc.syncPolicy ?? {}),
            });
        }
    }

    const rules = [];
    for (const rule of manifest.inboxRules) {
        if (rule.scope !== 'User') {
            rules.push({
                id: rule.id,
                name: rule.name,
                scope: rule.scope,
                presenterEmail: null,
                priority: rule.priority,
                conditionsJson: JSON.stringify(rule.conditions),
                actionsJson: JSON.stringify(rule.actions),
                isActive: rule.isActive !== false,
            });
            continue;
        }
        for (const presenterEmail of normalizedPresenters) {
            const isTemplate = presenterEmail === templateEmail;
            rules.push({
                id: isTemplate ? rule.id : deterministicUuid(`inbox-rule:${rule.name}:${presenterEmail}`),
                name: rule.name,
                scope: rule.scope,
                presenterEmail,
                priority: rule.priority,
                conditionsJson: JSON.stringify(rule.conditions),
                actionsJson: JSON.stringify(rule.actions),
                isActive: rule.isActive !== false,
            });
        }
    }

    const spaceGrants = [];
    for (const presenterEmail of normalizedPresenters) {
        for (const space of wiring.spaces) {
            spaceGrants.push({
                spaceId: space.spaceId,
                spaceKey: space.key,
                spaceName: space.name,
                ownerEmail: String(space.ownerEmail).toLowerCase(),
                presenterEmail,
                roleCode: wiring.presenter?.defaultSpaceRole ?? 'admin',
            });
        }
    }

    return {
        fixtureDir: plan.fixtureDir,
        presenters: normalizedPresenters,
        internalDomains: [...(manifest.internalDomains ?? ['morecheese.org', 'morecheese.example'])],
        categories: manifest.inboxCategories.map((c) => ({
            id: c.id,
            name: c.name,
            description: c.description,
            icon: c.icon,
            colorToken: c.colorToken,
            sortOrder: c.sortOrder,
        })),
        resolverTargets: manifest.entityResolverTargets.map((t) => ({ ...t })),
        accounts,
        rules,
        spaceGrants,
    };
}

/**
 * Execute all idempotent Unified Inbox seeding operations through an MJ `IMetadataProvider`
 * (works against both a live SQL Server MJ host and an in-memory provider in tests).
 */
export async function seedInboxWithProvider({
    provider,
    runViewFactory,
    systemUser,
    usersByEmail,
    plan,
    presenters = [DEFAULT_PRESENTER],
    dryRun = false,
    log = () => {},
}) {
    const ops = buildSeedOperations(plan, presenters);
    const rv = runViewFactory(provider);
    const counts = {
        channelTypesActivated: 0,
        governancePoliciesUpdated: 0,
        categoriesCreated: 0,
        resolversUpdated: 0,
        accountsCreated: 0,
        rulesCreated: 0,
        spaceSeatsCreated: 0,
        conversationPermissionsCreated: 0,
        headlineOrdersEnsured: 0,
    };

    const querySimple = async (entityName, extraFilter, fields, user = systemUser) => {
        const res = await rv.RunView({ EntityName: entityName, ExtraFilter: extraFilter, Fields: fields, ResultType: 'simple' }, user);
        if (!res.Success) throw new Error(`RunView(${entityName}) failed: ${res.ErrorMessage}`);
        return res.Results ?? [];
    };

    const queryEntities = async (entityName, extraFilter, user = systemUser) => {
        const res = await rv.RunView({ EntityName: entityName, ExtraFilter: extraFilter, ResultType: 'entity_object' }, user);
        if (!res.Success) throw new Error(`RunView(${entityName}) failed: ${res.ErrorMessage}`);
        return res.Results ?? [];
    };

    const saveRec = async (rec, label) => {
        if (dryRun) return;
        const ok = await rec.Save();
        if (!ok) {
            throw new Error(`Save failed (${label}): ${rec.LatestResult?.CompleteMessage ?? 'unknown error'}`);
        }
    };

    // Resolve presenter users up front
    for (const email of ops.presenters) {
        if (!usersByEmail.has(email)) {
            throw new Error(`Presenter user '${email}' not found in MJ: Users (push config/ or run mj user clone first).`);
        }
    }

    // 1. Activate LocalJsonMultiSource & MJCollaboration channel types
    const requiredDrivers = new Set(['LocalJsonMultiSource', 'MJCollaboration']);
    const channelTypes = await queryEntities(ENTITY.channelTypes, '');
    for (const ct of channelTypes) {
        if (requiredDrivers.has(ct.DriverClass) && !ct.IsActive) {
            ct.IsActive = true;
            await saveRec(ct, `activate channel type ${ct.DriverClass}`);
            counts.channelTypesActivated++;
        }
    }

    // 2. Ensure Organization Default Governance Policy includes InternalDomains
    const policies = await queryEntities(
        ENTITY.governancePolicies,
        `ScopeLevel = 'Organization' AND IsActive = 1`,
    );
    const orgPolicy = policies.find((p) => uuidsEqual(p.ID, ORG_DEFAULT_GOVERNANCE_POLICY_ID)) ?? policies[0];
    if (orgPolicy) {
        let cfg = {};
        try {
            cfg = orgPolicy.ConfigJSON ? JSON.parse(orgPolicy.ConfigJSON) : {};
        } catch {
            cfg = {};
        }
        const existingDomains = Array.isArray(cfg.InternalDomains) ? cfg.InternalDomains : [];
        const merged = [...new Set([...existingDomains.map((d) => String(d).toLowerCase()), ...ops.internalDomains])];
        const changed = merged.length !== existingDomains.length;
        if (changed) {
            orgPolicy.ConfigJSON = JSON.stringify({ ...cfg, InternalDomains: merged });
            await saveRec(orgPolicy, 'update org governance InternalDomains');
            counts.governancePoliciesUpdated++;
        }
    }

    // 3. Upsert org-level Inbox Categories (OwnerUserID IS NULL)
    const existingCategories = await querySimple(ENTITY.categories, 'OwnerUserID IS NULL', ['ID', 'Name']);
    const catByName = new Map(existingCategories.map((c) => [String(c.Name).toLowerCase(), c]));
    for (const cat of ops.categories) {
        if (catByName.has(cat.name.toLowerCase())) continue;
        const rec = await provider.GetEntityObject(ENTITY.categories, systemUser);
        rec.NewRecord();
        rec.ID = cat.id;
        rec.Name = cat.name;
        rec.Description = cat.description;
        rec.Icon = cat.icon;
        rec.ColorToken = cat.colorToken;
        rec.SortOrder = cat.sortOrder;
        rec.OwnerUserID = null;
        await saveRec(rec, `create inbox category ${cat.name}`);
        counts.categoriesCreated++;
    }

    // 4. Configure DeterministicT0 entity resolver Targets
    const resolvers = await queryEntities(ENTITY.resolvers, `DriverClass = 'DeterministicT0'`);
    const t0 = resolvers.find((r) => uuidsEqual(r.ID, DETERMINISTIC_T0_RESOLVER_ID)) ?? resolvers[0];
    if (t0) {
        let cfg = { RequireLiveReadAccess: true, DefaultConfidence: 0.9, MinTokenLength: 3, Targets: [] };
        try {
            const parsed = t0.ConfigurationJSON ? JSON.parse(t0.ConfigurationJSON) : null;
            if (parsed && typeof parsed === 'object') cfg = { ...cfg, ...parsed };
        } catch {
            // keep default cfg
        }
        const nextJson = JSON.stringify({ ...cfg, Targets: ops.resolverTargets });
        if (!t0.IsEnabled || t0.ConfigurationJSON !== nextJson) {
            t0.IsEnabled = true;
            t0.ConfigurationJSON = nextJson;
            await saveRec(t0, 'update DeterministicT0 resolver targets');
            counts.resolversUpdated++;
        }
    }

    // 5. Upsert Connected Accounts (Personal, Org Shared, Native Virtual)
    const existingAccounts = await querySimple(
        ENTITY.accounts,
        '',
        ['ID', 'ChannelTypeID', 'OwnerUserID', 'AccountScope', 'AddressOrHandle'],
    );
    for (const acc of ops.accounts) {
        const ownerUser = acc.presenterEmail ? usersByEmail.get(acc.presenterEmail) : null;
        const ownerId = ownerUser?.ID ?? null;
        const already = existingAccounts.find(
            (e) =>
                uuidsEqual(e.ID, acc.id) ||
                (uuidsEqual(e.ChannelTypeID, acc.channelTypeId) &&
                    e.AccountScope === acc.accountScope &&
                    (ownerId ? uuidsEqual(e.OwnerUserID, ownerId) : !e.OwnerUserID) &&
                    String(e.AddressOrHandle ?? '').toLowerCase() === acc.addressOrHandle.toLowerCase()),
        );
        if (already) continue;
        const rec = await provider.GetEntityObject(ENTITY.accounts, systemUser);
        rec.NewRecord();
        rec.ID = acc.id;
        rec.ChannelTypeID = acc.channelTypeId;
        rec.OwnerUserID = ownerId;
        rec.UserConnectedAccountID = null;
        rec.CredentialID = null;
        rec.AccountScope = acc.accountScope;
        rec.DisplayLabel = acc.displayLabel;
        rec.AddressOrHandle = acc.addressOrHandle;
        rec.SyncPolicyJSON = acc.syncPolicyJson;
        rec.HealthStatus = 'Healthy';
        rec.IsActive = true;
        await saveRec(rec, `create inbox account ${acc.displayLabel}`);
        counts.accountsCreated++;
    }

    // 6. Upsert Deterministic Inbox Rules
    const existingRules = await querySimple(ENTITY.rules, '', ['ID', 'Name', 'Scope', 'OwnerUserID']);
    for (const rule of ops.rules) {
        const ownerUser = rule.presenterEmail ? usersByEmail.get(rule.presenterEmail) : null;
        const ownerId = ownerUser?.ID ?? null;
        const already = existingRules.find(
            (e) =>
                uuidsEqual(e.ID, rule.id) ||
                (e.Name === rule.name &&
                    e.Scope === rule.scope &&
                    (ownerId ? uuidsEqual(e.OwnerUserID, ownerId) : !e.OwnerUserID)),
        );
        if (already) continue;
        const rec = await provider.GetEntityObject(ENTITY.rules, systemUser);
        rec.NewRecord();
        rec.ID = rule.id;
        rec.OwnerUserID = ownerId;
        rec.Scope = rule.scope;
        rec.Name = rule.name;
        rec.Priority = rule.priority;
        rec.ConditionsJSON = rule.conditionsJson;
        rec.ActionsJSON = rule.actionsJson;
        rec.IsActive = rule.isActive;
        await saveRec(rec, `create inbox rule ${rule.name}`);
        counts.rulesCreated++;
    }

    // 7. Ensure presenter membership on the 5 canonical Collaboration Spaces AND approved
    //    MJ: Resource Permissions on each Space's conversations (what MJCollaborationInboxProvider reads!)
    const hasCollabEntities =
        Boolean(provider.EntityByName?.(ENTITY.spaces)) &&
        Boolean(provider.EntityByName?.(ENTITY.spaceChats));

    if (hasCollabEntities) {
        const roles = await querySimple(ENTITY.spaceRoleTypes, '', ['ID', 'Code']);
        const roleIdByCode = new Map(roles.map((r) => [String(r.Code).toLowerCase(), r.ID]));
        const spaceIds = [...new Set(ops.spaceGrants.map((g) => g.spaceId))];
        const spaceInList = spaceIds.map((id) => `'${escapeSqlLiteral(id)}'`).join(', ');

        const existingSpaces = new Set(
            (await querySimple(ENTITY.spaces, `ID IN (${spaceInList})`, ['ID'])).map((s) => String(s.ID).toUpperCase()),
        );
        const existingMembers = await querySimple(
            ENTITY.spaceMembers,
            `SpaceID IN (${spaceInList})`,
            ['ID', 'SpaceID', 'UserID', 'Status'],
        );
        const spaceChats = await querySimple(
            ENTITY.spaceChats,
            `SpaceID IN (${spaceInList})`,
            ['ID', 'SpaceID', 'ConversationID'],
        );
        const convIds = [...new Set(spaceChats.map((c) => c.ConversationID).filter(Boolean))];
        const existingPerms = convIds.length > 0
            ? await querySimple(
                  ENTITY.resourcePermissions,
                  `ResourceTypeID = '${CONVERSATIONS_RESOURCE_TYPE_ID}' AND ResourceRecordID IN (${convIds.map((id) => `'${escapeSqlLiteral(id)}'`).join(', ')}) AND Type = 'User'`,
                  ['ID', 'ResourceRecordID', 'UserID', 'Status'],
              )
            : [];

        for (const grant of ops.spaceGrants) {
            if (!existingSpaces.has(grant.spaceId.toUpperCase())) continue;
            const presenterUser = usersByEmail.get(grant.presenterEmail);
            const ownerUser = usersByEmail.get(grant.ownerEmail) ?? systemUser;
            const roleId = roleIdByCode.get(grant.roleCode) ?? roleIdByCode.get('member');

            const hasSeat = existingMembers.some(
                (m) => uuidsEqual(m.SpaceID, grant.spaceId) && uuidsEqual(m.UserID, presenterUser.ID) && String(m.Status).trim() === 'Active',
            );
            if (!hasSeat && roleId) {
                const seat = await provider.GetEntityObject(ENTITY.spaceMembers, ownerUser);
                seat.NewRecord();
                seat.SpaceID = grant.spaceId;
                seat.UserID = presenterUser.ID;
                seat.SpaceRoleTypeID = roleId;
                seat.Band = 'Shared';
                seat.Status = 'Active';
                await saveRec(seat, `seat ${grant.presenterEmail} on ${grant.spaceKey}`);
                counts.spaceSeatsCreated++;
            }

            const chatsForSpace = spaceChats.filter((c) => uuidsEqual(c.SpaceID, grant.spaceId) && c.ConversationID);
            for (const chat of chatsForSpace) {
                const hasPerm = existingPerms.some(
                    (p) =>
                        uuidsEqual(p.ResourceRecordID, chat.ConversationID) &&
                        uuidsEqual(p.UserID, presenterUser.ID) &&
                        String(p.Status).trim() === 'Approved',
                );
                if (hasPerm) continue;
                const perm = await provider.GetEntityObject(ENTITY.resourcePermissions, systemUser);
                perm.NewRecord();
                perm.ResourceTypeID = CONVERSATIONS_RESOURCE_TYPE_ID;
                perm.ResourceRecordID = chat.ConversationID;
                perm.Type = 'User';
                perm.UserID = presenterUser.ID;
                perm.PermissionLevel = 'Edit';
                perm.Status = 'Approved';
                await saveRec(perm, `grant conversation permission ${chat.ConversationID} to ${grant.presenterEmail}`);
                existingPerms.push({
                    ResourceRecordID: chat.ConversationID,
                    UserID: presenterUser.ID,
                    Status: 'Approved',
                });
                counts.conversationPermissionsCreated++;
            }
        }
    }

    // 8. Ensure canonical headline Draft orders (ORDER-44821 and R-904) exist when Orders entity is installed
    //    (build-demo-db.sh excludes bulk generated/orders from push, so ensure these 2 demo orders exist!)
    if (provider.EntityByName?.(ENTITY.orderHeaders)) {
        const headlineOrders = [
            {
                id: 'E4B7C2A1-9D38-5F4E-A107-5A19C7A1B010',
                lineId: 'E4B7C2A1-9D38-5F4E-A107-5A19C7A1B011',
                orderNumber: 'ORDER-44821',
                productId: '098F9568-DA3F-5177-AA13-B867441584F6',
                amount: 48000,
                dueDate: '2026-12-31',
                description: 'Fromagerie Saint-Clair — World Cheese Cup 2026 Keynote Pavilion Platinum Sponsorship',
            },
            {
                id: 'E4B7C2A1-9D38-5F4E-A107-5A19C7A1B012',
                lineId: 'E4B7C2A1-9D38-5F4E-A107-5A19C7A1B013',
                orderNumber: 'R-904',
                productId: '23C8BE1D-3AE0-5413-AC7D-D7C779647A31',
                amount: 14500,
                dueDate: '2027-01-15',
                description: 'Fromagerie Saint-Clair — Annual Corporate Membership Renewal #R-904',
            },
        ];
        const existingOrders = await querySimple(
            ENTITY.orderHeaders,
            `OrderNumber IN ('ORDER-44821', 'R-904')`,
            ['ID', 'OrderNumber'],
        );
        const existingNums = new Set(existingOrders.map((o) => String(o.OrderNumber)));
        for (const ho of headlineOrders) {
            if (existingNums.has(ho.orderNumber)) continue;
            const order = await provider.GetEntityObject(ENTITY.orderHeaders, systemUser);
            order.NewRecord();
            order.ID = ho.id;
            order.OrderNumber = ho.orderNumber;
            order.OrderType = 'Sale';
            order.OrderDate = new Date('2026-11-18T00:00:00Z');
            order.Status = 'Draft';
            order.CompanyID = 'E8A1D92C-38A2-51E7-8FB2-12C9B7A65D30';
            order.BillToPersonID = '3C33BD05-03EC-5EEE-9EBF-F2F5F8815E99';
            order.TotalGross = ho.amount;
            order.AmountPaid = 0;
            order.Balance = ho.amount;
            order.DueDate = new Date(`${ho.dueDate}T00:00:00Z`);
            order.Origin = 'Online';
            order.FulfillmentStatus = 'Pending';
            order.InitialPaymentAmount = 0;
            await saveRec(order, `create headline order ${ho.orderNumber}`);

            if (provider.EntityByName?.(ENTITY.orderLines)) {
                const line = await provider.GetEntityObject(ENTITY.orderLines, systemUser);
                line.NewRecord();
                line.ID = ho.lineId;
                line.OrderHeaderID = ho.id;
                line.ProductID = ho.productId;
                line.CompanyID = 'E8A1D92C-38A2-51E7-8FB2-12C9B7A65D30';
                line.LineNumber = 1;
                line.Quantity = 1;
                line.UnitPrice = ho.amount;
                line.DiscountPct = 0;
                line.DiscountAmount = 0;
                line.ChargeAmount = 0;
                line.LineTax = 0;
                line.IsRollupParent = false;
                line.IsQuantityOverridden = false;
                line.FulfillmentStatus = 'Pending';
                line.Description = ho.description;
                line.LineTotalNet = ho.amount;
                line.LineTotalGross = ho.amount;
                await saveRec(line, `create headline order line ${ho.orderNumber}`);
            }
            counts.headlineOrdersEnsured++;
        }
    }

    // Export MJ_MOCK_COMM_DIR for this process (and callers that invoke InboxService.SyncAccount)
    process.env.MJ_MOCK_COMM_DIR = ops.fixtureDir;

    log(`load-inbox complete (${dryRun ? 'dry-run' : 'live'}): ${JSON.stringify(counts)}`);
    return { operations: ops, counts };
}

function importer(fromDir) {
    const req = createRequire(path.join(fromDir, 'package.json'));
    return (name) => import(pathToFileURL(req.resolve(name)).href);
}

async function bootstrapMjHost(mjDir) {
    const configFile = path.join(mjDir, 'mj.config.cjs');
    if (!fs.existsSync(configFile)) throw new Error(`No mj.config.cjs found in ${mjDir}`);
    const fromCli = importer(path.join(mjDir, 'packages', 'MJCLI'));
    const fromSync = importer(path.join(mjDir, 'packages', 'MetadataSync'));
    await fromCli('@memberjunction/server-bootstrap-lite/mj-class-registrations');
    const { LoadDynamicPackages, CliProcessId } = await fromCli('@memberjunction/dynamic-packages');
    const config = createRequire(configFile)(configFile);
    await LoadDynamicPackages({
        processId: CliProcessId('inbox:load'),
        tier: 'server',
        config,
        configFilePath: configFile,
        log: { info: () => {}, verbose: () => {}, warn: (m, e) => console.error(m, e instanceof Error ? e.message : e ?? '') },
    });
    const core = await fromSync('@memberjunction/core');
    const sql = (await fromSync('mssql')).default;
    const pool = new sql.ConnectionPool({
        server: process.env.DB_HOST,
        port: Number(process.env.DB_PORT ?? 1433),
        database: process.env.DB_DATABASE,
        user: process.env.DB_USERNAME,
        password: process.env.DB_PASSWORD,
        requestTimeout: 120000,
        options: {
            encrypt: false,
            trustServerCertificate: /^(y|true)$/i.test(process.env.DB_TRUST_SERVER_CERTIFICATE ?? ''),
            enableArithAbort: true,
        },
    });
    await pool.connect();
    const { SQLServerProviderConfigData, setupSQLServerClient } = await fromSync('@memberjunction/sqlserver-dataprovider');
    await setupSQLServerClient(new SQLServerProviderConfigData(pool, config.mjCoreSchema ?? '__mj'), { mode: 'task' });
    const { UserCache } = await fromSync('@memberjunction/generic-database-provider');
    return { core, pool, UserCache };
}

export async function load(opts) {
    const plan = loadInboxSeedPlan(opts.fixtureDir);
    if (opts.dryRun && !opts.mj) {
        const operations = buildSeedOperations(plan, opts.presenters);
        return { dryRunOffline: true, operations };
    }
    const { core, pool, UserCache } = await bootstrapMjHost(opts.mj);
    try {
        const provider = core.Metadata.Provider;
        const systemUser = UserCache.Instance.GetSystemUser?.() ?? UserCache.Instance.UserByName('System', false);
        const usersByEmail = new Map();
        for (const u of UserCache.Instance.Users) {
            if (u.Email) usersByEmail.set(String(u.Email).toLowerCase(), u);
        }
        return await seedInboxWithProvider({
            provider,
            runViewFactory: (p) => core.RunView.FromMetadataProvider(p),
            systemUser,
            usersByEmail,
            plan,
            presenters: opts.presenters,
            dryRun: opts.dryRun,
            log: (...a) => console.log(new Date().toISOString().slice(11, 19), ...a),
        });
    } finally {
        await pool.close();
    }
}

function main(argv) {
    try {
        const opts = parseArgs(argv);
        load(opts)
            .then((res) => {
                if (res.dryRunOffline) {
                    const op = res.operations;
                    console.log(
                        `[DRY-RUN] load-inbox plan validated: presenters=${op.presenters.join(',')} ` +
                        `accounts=${op.accounts.length} categories=${op.categories.length} ` +
                        `rules=${op.rules.length} resolverTargets=${op.resolverTargets.length} ` +
                        `spaceGrants=${op.spaceGrants.length} fixtureDir=${op.fixtureDir}`,
                    );
                }
                process.exitCode = 0;
            })
            .catch((err) => {
                console.error(`load-inbox error: ${err instanceof Error ? err.message : String(err)}`);
                process.exitCode = 1;
            });
    } catch (err) {
        console.error(`load-inbox error: ${err instanceof Error ? err.message : String(err)}`);
        process.exitCode = 2;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
    main(process.argv.slice(2));
}

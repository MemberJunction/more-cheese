#!/usr/bin/env node
/**
 * Release-only capture for the four classic dashboards created in the v1.2 seed.
 * System sync cannot edit the template's dashboards. Use the normal dashboard
 * entity lifecycle as their verified synthetic owner on a disposable build DB.
 */
import { existsSync, linkSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const template = 'demo.user@morecheese.org';
const ids = [
    '5A7C9E21-4D6B-4F83-B2E7-9C1D3F5A7B60',
    '9F177261-C909-52F2-8ACF-475613ABFB49',
    '82858464-5FFD-5DF7-A79E-E6DADD0652CA',
    '74420F91-79C0-59FF-8E4B-C4A4AFDC4C83',
];
const scratch = /^(?:MJPerf_Dash[0-9]+_[0-9a-fA-F]+|MJ_MoreCheese_ReleaseScratch_[A-Za-z0-9]+)$/;
const source = new URL('../config/dashboards/.dashboards.json', import.meta.url);

class CaptureError extends Error {}
function requireCondition(ok, message) {
    if (!ok) throw new CaptureError(message);
}

function checkTarget(database, output) {
    requireCondition(scratch.test(database), 'Supply --disposable-db with a permitted scratch database name.');
    requireCondition(output && path.isAbsolute(output) && output.endsWith('.sql') && !existsSync(output),
        'Supply --output with a new absolute .sql path.');
}

function layouts(rows) {
    requireCondition(rows.length === ids.length, 'Expected exactly four classic dashboards.');
    return ids.map(id => {
        const fields = rows.find(row => row.primaryKey.ID === id)?.fields;
        requireCondition(fields?.UserID === '@lookup:MJ: Users.Email=' + template &&
            typeof fields.Description === 'string' && JSON.parse(fields.UIConfigDetails)?.layout,
            'Unexpected dashboard ID, template reference or layout.');
        return { id, description: fields.Description, layout: fields.UIConfigDetails };
    });
}

async function loadDashboard(provider, owner, id) {
    const dashboard = await provider.GetEntityObject('MJ: Dashboards', owner);
    requireCondition(await dashboard.Load(id) && dashboard.ID.toUpperCase() === id &&
        dashboard.ContextCurrentUser?.ID?.toUpperCase() === owner.ID.toUpperCase() &&
        dashboard.UserID?.toUpperCase() === owner.ID.toUpperCase(), 'Missing dashboard or unexpected owner.');
    return dashboard;
}

function matches(dashboard, target) {
    return dashboard.UIConfigDetails === target.layout && dashboard.Description === target.description;
}

export async function capture({ database, output, config, provider, users, engine, rows }) {
    checkTarget(database, output);
    requireCondition(config.dbDatabase === database && (await provider.ExecuteSQL('SELECT DB_NAME() AS dbname'))[0]?.dbname === database,
        'Connected database does not match the confirmed scratch database.');
    const owner = users.UserByEmail(template);
    requireCondition(owner?.ID && owner.Email === template && owner.IsTemplate === true, 'Synthetic template user required.');
    const targets = layouts(rows);
    await engine.Config(false, owner, provider);
    const changed = [];
    for (const target of targets) {
        const dashboard = await loadDashboard(provider, owner, target.id);
        requireCondition(engine.GetDashboardPermissions(target.id, owner.ID).CanEdit, 'Dashboard edit permission required.');
        if (matches(dashboard, target)) continue;
        dashboard.UIConfigDetails = target.layout;
        dashboard.Description = target.description;
        requireCondition(dashboard.Validate().Success, 'Dashboard validation failed.');
        changed.push(dashboard);
    }
    if (!changed.length) return 0;

    // Never publish a partial log or overwrite an earlier capture, even in a race.
    const temp = mkdtempSync(path.join(path.dirname(output), '.dashboard-capture-'));
    const file = path.join(temp, 'layouts.sql');
    try {
        const logger = await provider.CreateSqlLogger(file, {
            formatAsMigration: true, escapeFlywaySyntax: true, prettyPrint: true,
            description: 'More Cheese template dashboards', statementTypes: 'mutations',
            logRecordChangeMetadata: false,
            schemaPlaceholders: [
                { schema: config.mjCoreSchema || '__mj', placeholder: '${mjSchema}' },
                { schema: 'morecheese_members', placeholder: '${flyway:defaultSchema}' },
            ],
        });
        try {
            for (const dashboard of changed) requireCondition(await dashboard.Save(), 'Dashboard save failed.');
        } finally {
            await logger.dispose();
        }
        for (const target of targets) {
            requireCondition(matches(await loadDashboard(provider, owner, target.id), target), 'Saved layout verification failed.');
        }
        const updates = readFileSync(file, 'utf8').match(/\$\{mjSchema\}\]?\.\[?spUpdateDashboard\b/gi);
        requireCondition(updates?.length === changed.length, 'Unexpected dashboard SQL capture.');
        linkSync(file, output);
        return changed.length;
    } finally {
        rmSync(temp, { recursive: true, force: true });
    }
}

async function main() {
    const { values } = parseArgs({ options: { 'disposable-db': { type: 'string' }, output: { type: 'string' } } });
    const database = values['disposable-db'];
    const { output } = values;
    checkTarget(database, output);
    // Resolve the same built MJ packages the host CLI uses, including its provider singletons.
    const cli = createRequire(path.resolve('packages/MJCLI/package.json'));
    const sync = cli.resolve('@memberjunction/metadata-sync');
    const host = createRequire(sync);
    const { LoadMJConfig, InitializeProvider, CleanupProvider } = await import(pathToFileURL(sync));
    const { UserCache } = await import(pathToFileURL(host.resolve('@memberjunction/generic-database-provider')));
    const { DashboardEngine } = await import(pathToFileURL(host.resolve('@memberjunction/core-entities')));
    const config = LoadMJConfig();
    requireCondition(config?.dbDatabase === database && (config.dbPlatform ?? 'sqlserver').toLowerCase() === 'sqlserver',
        'Use the confirmed SQL Server scratch database from the MJ root.');
    try {
        const provider = await InitializeProvider(config);
        const count = await capture({ database, output, provider, config, users: UserCache.Instance,
            engine: DashboardEngine.Instance, rows: JSON.parse(readFileSync(source, 'utf8')) });
        console.log(count ? `Captured ${count} dashboard updates.` : 'Layouts already match. No SQL output created.');
    } finally {
        await CleanupProvider();
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    main().catch(error => {
        console.error(error instanceof CaptureError ? error.message : 'Dashboard capture failed.');
        console.error('If saving started, rebuild the disposable database before retrying.');
        process.exitCode = 1;
    });
}

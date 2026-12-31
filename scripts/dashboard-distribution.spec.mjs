// Installs receive the config seed. A component available only in a developer's
// registry or metadata/ can leave an otherwise valid dashboard blank.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../config/', import.meta.url);
const read = url => readFileSync(url, 'utf8');
const json = path => JSON.parse(read(new URL(path, root)));
const key = (namespace, name, version) => namespace + '/' + name + '@' + version;
const ROLE_DASHBOARDS = [1, 2, 3, 4, 5, 6].map(n => '75850004-0001-4000-8000-00000000000' + n);
const isRecordDashboard = row => Boolean(row.fields?.UIConfigDetails?.BoundEntityName);
const RETIRED_CLASSIC = ['5A7C9E21-4D6B-4F83-B2E7-9C1D3F5A7B60', '9F177261-C909-52F2-8ACF-475613ABFB49',
    '82858464-5FFD-5DF7-A79E-E6DADD0652CA', '74420F91-79C0-59FF-8E4B-C4A4AFDC4C83'];

function records(folder) {
    return readdirSync(new URL(folder, root))
        .filter(file => /^\..+\.json$/.test(file) && file !== '.mj-sync.json')
        .flatMap(file => json(folder + '/' + file));
}

function checkLocal(spec, url, components) {
    const id = key(spec.namespace, spec.name, spec.version);
    assert.ok(components.has(id), 'Missing component record ' + id);
    assert.equal(spec.location, 'embedded', id);
    assert.ok(!spec.registry && !spec.registryId && !spec.registryName, 'External registry for ' + id);
    const code = spec.code?.startsWith('@file:') ? read(new URL(spec.code.slice(6), url)) : spec.code;
    assert.ok(code?.trim(), 'Missing local code for ' + id);
    for (const child of spec.dependencies ?? []) checkLocal(child, url, components);
}

test('the six role dashboards resolve components, views and queries in the release seed', () => {
    const order = json('.mj-sync.json').directoryOrder;
    const dashboards = records('dashboards');
    const roleDashboards = dashboards.filter(row => !isRecordDashboard(row));
    assert.deepEqual(roleDashboards.map(row => row.primaryKey.ID.toUpperCase()).sort(), ROLE_DASHBOARDS,
        'Expected exactly the six role dashboards');
    const components = new Map(records('components').map(({ fields: f }) =>
        [key(f.Namespace, f.Name, f.Version), f]));
    for (const [id, f] of components) {
        assert.equal(f.SourceRegistryID, null, id);
        assert.equal(f.Status, 'Published', id);
        assert.equal(f.ApprovalStatus, 'Approved', id);
        const url = new URL('components/' + f.Specification.slice(6), root);
        const spec = json(url);
        assert.equal(key(spec.namespace, spec.name, spec.version), id);
        checkLocal(spec, url, components);
    }

    const ids = folder => new Set(records(folder).map(row => row.primaryKey.ID.toUpperCase()));
    const views = ids('user-views');
    const queries = ids('queries');
    const used = new Set();
    function visit(node) {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'Component') {
            const id = key(node.componentNamespace, node.componentName, node.componentVersion);
            assert.ok(!node.componentRegistry && !node.registry, id);
            assert.ok(components.has(id), 'Missing dashboard component ' + id);
            used.add(id);
        }
        if (node.viewId) assert.ok(views.has(node.viewId.toUpperCase()), node.viewId);
        if (node.queryId) assert.ok(queries.has(node.queryId.toUpperCase()), node.queryId);
        Object.values(node).forEach(visit);
    }
    for (const { fields: { UIConfigDetails: layout } } of dashboards) {
        visit(typeof layout === 'string' ? JSON.parse(layout) : layout);
    }
    for (const id of ['ExecutiveMembershipRevenuePulse', 'CFOReceivablesRevenueBreakdown', 'MemberGrowthEventsOverview']) {
        assert.ok([...used].some(key => key.includes('/' + id + '@')), 'Missing role dashboard component ' + id);
    }
    for (const folder of ['components', 'user-views', 'queries', 'dashboard-categories']) {
        assert.ok(order.includes(folder) && order.indexOf(folder) < order.indexOf('dashboards'), folder);
    }
});

test('an embedded dependency cannot redirect a grandchild to Skip', () => {
    const local = { namespace: 'demo', name: 'Tile', version: '1', location: 'embedded', code: '() => null' };
    const components = new Set(['demo/Tile@1']);
    const leaf = { ...local };
    const tree = { ...local, dependencies: [{ ...local, dependencies: [leaf] }] };
    checkLocal(tree, root, components);
    leaf.registry = 'Skip';
    assert.throws(() => checkLocal(tree, root, components), /External registry/);
});

// Exercise the standalone loader without a JSX compiler or browser dependency.
function panelLoader(file, method, pageSize, RunView, metric) {
    const source = read(new URL('components/code/' + file + '.js', root));
    const start = source.indexOf('  const batchSize =');
    const end = source.indexOf('  useEffect(', start);
    assert.ok(start >= 0 && end > start);
    const factory = new Function('pageSize', 'utilities', 'currentMetric', source.slice(start, end) + '\nreturn ' + method + ';');
    return factory(pageSize, { rv: { RunView } }, metric);
}

const growthLoader = (size, run) => panelLoader('member-growth-dashboard', 'loadGrowth', size, run);
const learningLoader = (metric, run) => panelLoader('learning', 'loadLearning', 2, run, metric);

test('member growth retains earlier joins, ignores invalid dates and honors provider page limits', async () => {
    const dates = ['2001', '2018', '2021', '2022', '2023', '2024', '2024', null, 'invalid'];
    const records = dates.map((JoinDate, index) => ({ ID: String(index), JoinDate }));
    const offsets = [];
    const load = growthLoader(5, ({ StartRow, MaxRows, Fields, OrderBy }) => {
        assert.equal(MaxRows, 5);
        assert.deepEqual(Fields, ['ID', 'JoinDate']);
        assert.equal(OrderBy, 'ID');
        offsets.push(StartRow);
        return { Success: true, TotalRowCount: records.length, Results: records.slice(StartRow, StartRow + 2) };
    });
    const result = await load(() => false, () => {});
    assert.deepEqual(offsets, [0, 2, 4, 6, 8]);
    assert.equal(result.summaryMetrics.historicalBaseline, 1);
    assert.equal(result.summaryMetrics.fiveYearAdditions, 6);
    assert.deepEqual(result.yearlyGrowthData.map(row => row.cumulativeTotal), [2, 3, 4, 5, 7]);
});

test('member growth handles empty results, cancellation and a provider repeating its first page', async () => {
    const empty = growthLoader(0, ({ MaxRows }) => {
        assert.equal(MaxRows, 1000);
        return { Success: true, Results: [] };
    });
    assert.deepEqual((await empty(() => false, () => {})).yearlyGrowthData, []);
    const page = { Success: true, Results: [{ ID: 'one', JoinDate: '2024-01-01' }] };
    let calls = 0;
    const load = growthLoader(1, () => {
        assert.ok(++calls <= 3, 'Expected termination on first repeated page');
        return page;
    });
    assert.equal(await load(() => true, assert.fail), undefined);
    await assert.rejects(load(() => false, () => {}), /did not advance/);
});

test('local dashboard distribution omits the Skip registry credential', () => {
    const registryID = '2A57B546-B17A-4EB1-AC02-E92F7F46E435';
    const present = records('credentials').some(({ fields, primaryKey }) =>
        primaryKey.ID.toUpperCase() === registryID || /^component registry:\s*skip$/i.test(fields.Name));
    assert.equal(present, false, 'The local dashboard bundle must not provision the Skip registry credential');
});

test('learning panels aggregate the selected columns and preserve non-cohort course titles', async () => {
    async function report(metric, records) {
        const load = learningLoader(metric, ({ Fields, OrderBy, ExtraFilter, StartRow, MaxRows }) => {
            assert.equal(OrderBy, 'ID');
            if (metric === 'attendance') {
                assert.equal(ExtraFilter, "AttendanceStatus = 'Attended' AND CheckInAt IS NOT NULL");
                assert.deepEqual(Fields, ['ID', 'CheckInAt']);
            }
            const data = records.slice(StartRow, StartRow + MaxRows);
            return { Success: true, Results: data.map((item, i) => ({ ID: String(StartRow + i), ...item })) };
        });
        return load(() => false);
    }
    const past = await report('events', [{ EventStartsAt: '2001-03-01' }, { EventStartsAt: '2002-01-01' }]);
    assert.equal(past.isPastFallback, true);
    assert.equal(past.rows[0].id, '1');
    const attendance = await report('attendance', [{ CheckInAt: '2026-10-01T01:00:00+02:00' }]);
    assert.deepEqual(attendance.rows, [{ quarter: '2026-Q3', attendeeCount: 1 }]);
    const completions = await report('completions', [{ CompletedOn: '2026-02-18' }, { CompletedOn: 'invalid' }]);
    assert.deepEqual(completions.rows, [{ month: '2026-02', completionCount: 1 }]);
    const courses = await report('courses', [
        { Course: 'Milk (Raw) (Oak cohort)' }, { Course: 'Milk' }, { Course: 'Milk (Raw) (Elm cohort)' }
    ]);
    assert.deepEqual(courses.rows[0], { courseTitle: 'Milk (Raw)', totalEnrolled: 2 });
    const duration = await report('duration', [{ DurationWeeks: 10 }, { DurationWeeks: 4 }, { DurationWeeks: 4 }]);
    assert.deepEqual(duration.rows[0], { durationWeeks: 4, offeringsCount: 2 });
});

test('learning stops on cancellation, failed queries and non-advancing pages', async () => {
    const failure = learningLoader('attendance', () => ({ Success: false, ErrorMessage: 'Test failure' }));
    await assert.rejects(failure(() => false), /Test failure/);
    let calls = 0;
    const repeated = learningLoader('duration', () => {
        assert.ok(++calls <= 3);
        return { Success: true, Results: [{ ID: 'a' }, { ID: 'b' }] };
    });
    assert.equal(await repeated(() => true), undefined);
    await assert.rejects(repeated(() => false), /did not advance/);
});

// An old conversation opens its linked version even when a newer component
// exists. Test the link, the saved content and each transitive dependency.
function checkArtifactSpec(reference, base, releaseSpecs) {
    assert.match(reference, /^@file:.*\.json$/);
    const url = new URL(reference.slice(6), base);
    assert.ok(url.href.startsWith(root.href), 'Spec must ship in config');
    const spec = JSON.parse(read(url));
    assert.equal(spec.location, 'embedded', url.href);
    assert.ok(!spec.registry && !spec.registryId && !spec.registryName, url.href);
    if (releaseSpecs.has(url.href)) {
        assert.ok(spec.code, 'Empty local component ' + spec.name);
        return;
    }
    assert.ok(spec.code?.trim(), 'Missing local artifact code ' + spec.name);
    assert.ok(spec.dependencies?.length, 'Missing release component ' + spec.name);
    for (const child of spec.dependencies) checkArtifactSpec(child, url, releaseSpecs);
}

test('conversations open local versions backed by the published component catalog', () => {
    const releaseSpecs = new Set(records('components').map(({ fields }) =>
        new URL('components/' + fields.Specification.slice(6), root).href));
    const links = new Set(records('conversation-detail-artifacts').map(({ fields }) =>
        fields.ArtifactVersionID.toUpperCase()));
    const artifacts = records('artifacts').filter(row => row.fields.TypeID.endsWith('=Component'));
    assert.ok(artifacts.length >= 23, 'Lost a seeded conversation component');
    for (const row of artifacts) {
        const versions = row.relatedEntities['MJ: Artifact Versions'];
        const latest = versions.reduce((a, b) => a.fields.VersionNumber > b.fields.VersionNumber ? a : b);
        assert.ok(links.has(latest.primaryKey.ID.toUpperCase()), 'Stale link to ' + row.fields.Name);
        checkArtifactSpec(latest.fields.Content, new URL('artifacts/', root), releaseSpecs);
    }
});

test('activity counts each linked activity once, uses UTC, and only requests the required columns', async () => {
    const read = ({ EntityName, Fields, ExtraFilter }) => {
        const page = Results => ({ Success: true, Results });
        if (EntityName === 'MoreCheese: Member Profiles') {
            assert.deepEqual(Fields, ['ID', 'PersonID']);
            return page([{ ID: 'p', PersonID: 'Person' }]);
        }
        if (EntityName.endsWith(': Activity Links')) {
            assert.equal(ExtraFilter, "Entity = 'MJ_BizApps_Common: People'");
            return page([{ ID: 'a', RecordUUID: 'PERSON', ActivityID: 'item' },
                { ID: 'b', RecordUUID: 'Person', ActivityID: 'ITEM' },
                { ID: 'c', RecordUUID: 'Other', ActivityID: 'item2' }]);
        }
        assert.deepEqual(Fields, ['ID', 'StartedAt']);
        return page([{ ID: 'Item', StartedAt: '2026-02-01T01:00:00+02:00' },
            { ID: 'Item2', StartedAt: '2026-03-01' }]);
    };
    const load = panelLoader('activities', 'loadActivity', 10, read, 'timeline');
    assert.deepEqual(await load(() => false), { buckets: [{ period: '2026-01', count: 1 }], total: 1, members: 1 });
    assert.equal(await load(() => true), undefined);
});

test('email activity has its own projected read without downloading member profiles', async () => {
    const load = panelLoader('activities', 'loadActivity', 10, ({ Fields, ExtraFilter }) => {
        assert.deepEqual(Fields, ['ID', 'Outcome']);
        assert.equal(ExtraFilter, "ActivityType = 'Email'");
        return { Success: true, Results: [{ ID: 'a', Outcome: 'Connected' }, { ID: 'b', Outcome: null }] };
    }, 'email');
    const result = await load(() => false);
    assert.equal(result.total, 2);
    assert.deepEqual(result.outcomes.map(x => [x.outcome, x.percentage]), [['Connected', 50], ['Unspecified', 50]]);
});

test('the Skip authoring client is still installed for users with their own key', () => {
    const manifest = json('../mj-app.json');
    assert.equal(manifest.dependencies['skip-client'].repository, 'https://github.com/BlueCypress/Skip-Client-Open-App');
});

// The grid displays pins even if their targets aren't copied. Switch Dashboard
// needs the new presenter to own the Config dashboards referenced by those pins.
test('the template owns every pinned dashboard, its category and its library link', () => {
    const { email } = json('../mj-app.json').templateUser;
    assert.ok(records('users').some(row => row.fields.Email === email && row.fields.IsTemplate && row.fields.IsActive));
    const owner = '@lookup:MJ: Users.Email=' + email;
    const settings = records('user-settings').find(row => row.fields.Setting === 'HomeApp.PinnedItems'
        && row.fields.UserID === owner);
    assert.ok(settings, 'Missing template Home pins');
    const pins = JSON.parse(settings.fields.Value).filter(pin => pin.ResourceType === 'Dashboards');
    const targets = new Set(pins.map(pin => pin.Configuration.dashboardId.toUpperCase()));
    assert.equal(targets.size, pins.length);
    assert.deepEqual([...targets].sort(), ROLE_DASHBOARDS);
    const pinned = JSON.parse(settings.fields.Value);
    assert.deepEqual(pinned.map(pin => pin.Sequence), pinned.map((_, index) => index), 'Pins must be numbered 0..n in order');
    assert.equal(pinned[0].DisplayName, 'Conversations');
    for (const pin of pins) {
        assert.match(pin.Thumbnail ?? '', /^data:image\/jpeg;base64,/, 'Missing thumbnail for ' + pin.DisplayName);
        const bytes = Buffer.from(pin.Thumbnail.split(',')[1], 'base64');
        assert.ok(bytes.length > 2000 && bytes.length < 16000, 'Thumbnail size for ' + pin.DisplayName);
        assert.equal(bytes[0], 0xff, 'Thumbnail is not a JPEG: ' + pin.DisplayName);
    }
    for (const pin of pins) {
        assert.equal(pin.Configuration.recordId.toUpperCase(), pin.Configuration.dashboardId.toUpperCase(), pin.DisplayName);
    }
    const dashboards = records('dashboards').filter(row => !isRecordDashboard(row));
    const categories = new Set(records('dashboard-categories').filter(row => row.fields.UserID === owner)
        .map(row => row.primaryKey.ID.toUpperCase()));
    const links = records('dashboard-category-links').filter(row => row.fields.UserID === owner);
    // Clones reuse names, so sync must reference the original IDs unambiguously.
    for (const { fields } of dashboards) {
        assert.equal(fields.UserID, owner, 'Dashboard would be left behind on clone: ' + fields.Name);
        assert.equal(fields.Type, 'Config', fields.Name);
        assert.ok(categories.has(fields.CategoryID.toUpperCase()), 'Missing template category for ' + fields.Name);
    }
    for (const { fields } of links) {
        assert.ok(categories.has(fields.DashboardCategoryID.toUpperCase()), 'Missing link category for ' + fields.DisplayName);
    }
    assert.deepEqual(new Set(dashboards.map(row => row.primaryKey.ID.toUpperCase())), targets);
    assert.deepEqual(new Set(links.map(row => row.fields.DashboardID.toUpperCase())), targets);
});

test('system sync shares the saved views without trying to grant edits on presenter dashboards', () => {
    const views = json('user-views/.role-dashboard-views.json');
    const permissions = json('resource-permissions/.role-dashboard-permissions.json');
    for (const { fields } of permissions) {
        assert.equal(fields.ResourceTypeID, '@lookup:MJ: Resource Types.Name=User Views');
        assert.equal(fields.RoleID, '@lookup:MJ: Roles.Name=UI');
        assert.equal(fields.PermissionLevel, 'View');
        assert.equal(fields.Status, 'Approved');
    }
    assert.deepEqual(new Set(permissions.map(row => row.fields.ResourceRecordID.toUpperCase())),
        new Set(views.map(row => row.primaryKey.ID.toUpperCase())));
});

test('release capture maps MJ procedures separately from the app schema', () => {
    for (const path of ['.mj-sync.json', '../generated/.mj-sync.json']) {
        const rules = json(path).sqlLogging.schemaPlaceholders;
        const mapping = new Map(rules.map(rule => [rule.schema, rule.placeholder]));
        assert.equal(mapping.get('__mj'), '${mjSchema}');
        assert.equal(mapping.get('morecheese_members'), '${flyway:defaultSchema}');
    }
});

test('the retired classic dashboards stay out of the seed while conversations keep their components', () => {
    const retired = new Set(RETIRED_CLASSIC);
    for (const folder of ['dashboards', 'dashboard-category-links']) {
        for (const row of records(folder)) {
            assert.ok(!retired.has(row.primaryKey.ID.toUpperCase()), 'Retired dashboard row in ' + folder);
            assert.ok(!retired.has(String(row.fields.DashboardID ?? '').toUpperCase()), 'Link to a retired dashboard');
        }
    }
    const removals = new Set(json('../data/pk-removals.json').removals.map(row => row.id.toUpperCase()));
    for (const id of RETIRED_CLASSIC) assert.ok(removals.has(id), 'Undeclared removal ' + id);
    const migration = readdirSync(new URL('../migrations/', root)).find(file => /Retire_Classic_Dashboards\.sql$/.test(file));
    assert.ok(migration, 'Missing migration that retires the seeded classic dashboards');
    const sql = read(new URL('../migrations/' + migration, root)).toUpperCase();
    for (const id of RETIRED_CLASSIC) assert.ok(sql.includes(id), 'Migration does not retire ' + id);

    // The five classic components no longer sit on a dashboard but still back seeded chats.
    const dependencies = new Set();
    for (const row of records('artifacts')) {
        for (const { fields } of row.relatedEntities?.['MJ: Artifact Versions'] ?? []) {
            if (fields.Content?.startsWith('@file:')) dependencies.add(new URL(fields.Content.slice(6), new URL('artifacts/', root)).href);
        }
    }
    for (const file of readdirSync(new URL('artifacts/spec/', root))) {
        for (const ref of json('artifacts/spec/' + file).dependencies ?? []) {
            dependencies.add(new URL(ref.slice(6), new URL('artifacts/spec/', root)).href);
        }
    }
    for (const { fields } of json('components/.components.json')) {
        const spec = new URL('components/' + fields.Specification.slice(6), root).href;
        assert.ok(dependencies.has(spec), 'Unused classic component ' + fields.Name);
    }
});

function fixtureView(tables) {
    return ({ EntityName, Fields, ExtraFilter, OrderBy, StartRow, MaxRows }) => {
        assert.equal(OrderBy, 'ID');
        assert.equal(MaxRows, 2);
        const table = EntityName.split(': ')[1];
        if (table === 'Order Headers') {
            assert.equal(ExtraFilter, "Status IN ('Confirmed','Posted','Fulfilled') AND OrderType = 'Sale'");
        }
        if (table === 'Order Lines') assert.equal(ExtraFilter, 'IsRollupParent = 0');
        const rows = tables[table];
        assert.ok(rows, 'Unexpected read of ' + table);
        const Results = rows.slice(StartRow, StartRow + MaxRows)
            .map(row => Object.fromEntries(Fields.map(field => [field, row[field]])));
        return { Success: true, Results, TotalRowCount: rows.length };
    };
}

test('finance distinguishes sales, membership category totals, net dues and members without orders', async () => {
    const read = fixtureView({
        'Order Headers': [
            { ID: 'A', OrderDate: '2025-03-01', TotalGross: 100, BillToPersonID: 'M' },
            { ID: 'B', OrderDate: '2026-03-01', TotalGross: 150, BillToPersonID: 'm' }
        ],
        Products: [
            { ID: 'P', ProductCategory: 'Memberships', Name: 'Individual' },
            { ID: 'Q', ProductCategory: 'Creamery & Associate Memberships', Name: 'Associate' },
            { ID: 'R', ProductCategory: 'Events', Name: 'Contest' }
        ],
        'Order Lines': [
            { ID: '1', ProductID: 'p', OrderHeaderID: 'a', LineTotalNet: 90 },
            { ID: '2', ProductID: 'q', OrderHeaderID: 'b', LineTotalNet: 40 },
            { ID: '3', ProductID: 'r', OrderHeaderID: 'b', LineTotalNet: 100 },
            { ID: '4', ProductID: 'r', OrderHeaderID: 'ineligible', LineTotalNet: 999 }
        ],
        'Member Profiles': [
            { ID: '1', PersonID: 'm', JoinDate: '2024-01-01' },
            { ID: '2', PersonID: 'other', JoinDate: '2024-04-01' }
        ]
    });
    const load = metric => panelLoader('finance', 'loadFinance', 2, read, metric)(() => false);
    const annual = await load('annual');
    assert.equal(annual[0].percentDelta, 50);
    assert.equal(annual[1].priorRevenue, null);
    assert.equal(annual[1].percentDelta, null);
    assert.deepEqual((await load('monthly')).map(row => row.revenue), [100, 150]);
    assert.deepEqual((await load('category')).map(row => row.amount), [100, 90, 40]);
    assert.deepEqual((await load('dues')).map(row => row.amount), [90, 40]);
    assert.deepEqual((await load('duesTrend')).map(row => row.revenue), [90, 40]);
    assert.equal((await load('lifetime'))[0].averageLtv, 125);
});

test('member signals retain unmatched profiles and exclude course enrollments from events-only results', async () => {
    const read = fixtureView({
        'Member Profiles': ['a', 'b', 'c'].map(ID => ({ ID, PersonID: ID, Region: 'EU', Person: ID })),
        'Member Renewal Signals': [
            { ID: '1', PersonID: 'A', MembershipTier: 'Individual', OrdersCount: 2, EventsAttendedCount: 3 },
            { ID: '2', PersonID: 'B', EventsAttendedCount: 4, CoursesEnrolledCount: 1 }
        ]
    });
    const load = metric => panelLoader('signals', 'loadSignals', 2, read, metric)(() => false);
    assert.deepEqual((await load('ranking')).map(row => row.TotalActivityScore), [5, 4, 0]);
    assert.deepEqual((await load('eventsOnly')).map(row => row.Person), ['a']);
    assert.deepEqual((await load('tiers')).map(row => row.MembershipTier), ['Individual', '(Unspecified)', '(Unspecified)']);
    assert.deepEqual((await load('regionalMembers')).map(row => row.Region), ['EU', 'EU', 'EU']);
});

test('finance and signals stop after cancellation or a repeated page', async () => {
    for (const [file, method, metric] of [['finance', 'loadFinance', 'annual'], ['signals', 'loadSignals', 'tiers']]) {
        let calls = 0;
        const load = panelLoader(file, method, 2, () => {
            assert.ok(++calls <= 2);
            return { Success: true, Results: [{ ID: 'a' }, { ID: 'b' }] };
        }, metric);
        assert.equal(await load(() => true), undefined);
        await assert.rejects(load(() => false), /did not advance/);
    }
});

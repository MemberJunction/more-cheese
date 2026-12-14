import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { capture } from './capture-dashboard-layouts.mjs';

function fixture(t, database = 'MJPerf_Dash124_01a26a95') {
    const dir = mkdtempSync(path.join(tmpdir(), 'classic-dashboards-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const rows = JSON.parse(readFileSync(new URL('../config/dashboards/.dashboards.json', import.meta.url), 'utf8'));
    const owner = { ID: 'fixture', Email: 'demo.user@morecheese.org', IsTemplate: true };
    const stored = rows.map(row => ({ ID: row.primaryKey.ID, UserID: owner.ID, Name: 'untouched' }));
    const state = { saves: 0, logs: 0, closed: 0 };
    const provider = {
        ExecuteSQL: async () => [{ dbname: database }],
        async GetEntityObject(entity, user) {
            assert.equal(entity, 'MJ: Dashboards');
            assert.equal(user, owner);
            return {
                ContextCurrentUser: user,
                async Load(id) {
                    const record = stored.find(item => item.ID === id);
                    Object.assign(this, record);
                    return Boolean(record);
                },
                Validate() { return { Success: this.ID !== state.invalid }; },
                async Save() {
                    state.saves++;
                    if (this.ID === state.failed) return false;
                    assert.equal(this.Name, 'untouched');
                    const { UIConfigDetails, Description } = this;
                    Object.assign(stored.find(item => item.ID === this.ID), { UIConfigDetails, Description });
                    appendFileSync(state.file, 'EXEC [${mjSchema}].spUpdateDashboard\n');
                    return true;
                },
            };
        },
        async CreateSqlLogger(file, options) {
            state.logs++;
            state.file = file;
            assert.equal(options.logRecordChangeMetadata, false);
            assert.equal(options.schemaPlaceholders[0].placeholder, '${mjSchema}');
            return { dispose: async () => { state.closed++; } };
        },
    };
    return { database, config: { dbDatabase: database }, provider, rows, output: path.join(dir, 'result.sql'),
        users: { UserByEmail: () => owner }, owner, stored, state,
        engine: { Config: async () => {}, GetDashboardPermissions: id => ({ CanEdit: id !== state.denied }) } };
}

for (const db of ['MJPerf_Dash124_01a26a95', 'MJ_MoreCheese_ReleaseScratch_42']) {
    test('captures only changed layouts and leaves no duplicate log on rerun for ' + db, async t => {
        const f = fixture(t, db);
        assert.equal(await capture(f), 4);
        assert.equal(f.state.closed, 1);
        assert.ok(existsSync(f.output));
        await assert.rejects(capture(f), /new absolute/);
        const next = f.output + '.sql';
        assert.equal(await capture({ ...f, output: next }), 0);
        assert.equal(existsSync(next), false);
        assert.equal(f.state.logs, 1);
        f.stored[2].Description = 'older';
        assert.equal(await capture({ ...f, output: next }), 1);
        assert.equal(f.state.saves, 5);
    });
}

for (const [label, change] of Object.entries({
    'production name': f => { f.database = f.config.dbDatabase = 'Production'; },
    'incorrect configured DB': f => { f.config.dbDatabase = 'other'; },
    'incorrect connected DB': f => { f.provider.ExecuteSQL = async () => [{ dbname: 'other' }]; },
    'non-template user': f => { f.owner.IsTemplate = false; },
    'different email': f => { f.owner.Email = 'other'; },
    'unknown ID': f => { f.rows[3].primaryKey.ID = 'different'; },
    'missing dashboard': f => { f.stored.pop(); },
    'different owner': f => { f.stored[3].UserID = 'other'; },
    'denied edit': f => { f.state.denied = f.stored[3].ID; },
    'invalid dashboard': f => { f.state.invalid = f.stored[3].ID; },
    'existing output': f => { writeFileSync(f.output, 'existing'); },
})) {
    test('rejects before saving or logging for ' + label, async t => {
        const f = fixture(t);
        change(f);
        await assert.rejects(capture(f));
        assert.equal(f.state.saves, 0);
        assert.equal(f.state.logs, 0);
    });
}

test('a failed save closes the logger and publishes no partial capture', async t => {
    const f = fixture(t);
    f.state.failed = f.stored[2].ID;
    await assert.rejects(capture(f), /save failed/);
    assert.equal(f.state.closed, 1);
    assert.equal(existsSync(f.output), false);
});

test('CLI rejects a missing or malformed scratch name before loading MJ', () => {
    const script = fileURLToPath(new URL('./capture-dashboard-layouts.mjs', import.meta.url));
    for (const name of ['', 'MJPerf_Dash124_xyz', 'MJ_MoreCheese_ReleaseScratch_', 'Production']) {
        const result = spawnSync(process.execPath, [script, '--disposable-db', name], { encoding: 'utf8' });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /permitted scratch/);
    }
});

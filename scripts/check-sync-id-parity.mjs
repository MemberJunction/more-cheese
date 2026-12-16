#!/usr/bin/env node
/**
 * Assert that MetadataSync migrations insert exactly the primary keys in
 * generated/ for every loom-classified directory. Keys are every field on
 * the record's primaryKey (not only ID) matched to the corresponding
 * spCreate/spUpdate argument. A directory that yields zero keys fails.
 *
 * ── RULE 1 — every key in a loom directory reaches a host ──────────────────────────────────────
 * A key in generated/ that no seed inserts (or that a later seed deletes) is missing. This is the
 * failure the gate exists for: a seed cut before a record was added.
 *
 * ── RULE 2 — every key a seed inserts is owned by something ────────────────────────────────────
 * A key a seed inserts under a loom directory's entity, that the directory does not hold, is extra
 * unless one of these accounts for it. The v7.1.x seed (#170) is the first one cut on top of earlier
 * seeds with IS-A families and server-side writes in the data, and every one of these showed up as
 * a false "extra" there:
 *   • another directory in generated/, config/ or metadata/ declares the key. An IS-A child's save
 *     writes its parent row under the parent entity (Sales Accounts → Organizations, Planning
 *     Priority Tasks → Tasks), and an entity can be split across trees (MJ: Artifacts in
 *     generated/, config/ and metadata/). Keys are UUIDs, so one declared anywhere is owned.
 *   • a later seed deletes it. The v7.1.x seed replaces the legacy meeting attendees and agenda
 *     items the v1.2.x seed inserted, with hand-written `DELETE … WHERE [ID] IN (…)` statements.
 *   • the directory's ownership entry names `serverCreatedRows`: rows the app's own server code
 *     writes when the push saves a record (Tasks seats a meeting's organizer as an attendee; Sales
 *     drafts an order for a won deal). They are listed, with the reason, and do not fail.
 * Entity names compare case-insensitively: a seed logs `Plan SWOT Items` for the entity the
 * directory's .mj-sync.json calls `Plan Swot Items`, and MJ resolves either.
 *
 * ── DEFERRED DIRECTORIES — the one exception to RULE 1 ────────────────────────────────────────
 * A directory whose ownership entry names `seedDeferred` (a non-empty reason) ships knowingly short:
 * the v7.1.x seed leaves out the orders and payments Loom generated since v1.3.x, because the push
 * refuses them. Its missing keys are reported with the reason and do not fail. Its extra keys still
 * fail under RULE 2, an entry without a reason fails, and a deferral with nothing missing fails, so
 * the entry is removed once a seed ships the records. `check-release-seed-coverage.mjs` applies the
 * same rule.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const rootDir = process.cwd();
const ownership = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/ownership.json'), 'utf8'));
const generatedRoot = path.join(rootDir, 'generated');
const migrationsDir = path.join(rootDir, 'migrations');
const SYNC_TREES = ['generated', 'config', 'metadata'];

const loomDirs = Object.entries(ownership.directories)
  .filter(([, v]) => v.classification === 'loom')
  .map(([k]) => k)
  .sort();

const UUID_RE = /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/;

function normalizeValue(v) {
  if (v === undefined || v === null) return null;
  const s = String(v);
  if (UUID_RE.test(s)) {
    return s.toUpperCase();
  }
  return s;
}

function canonKey(pk, fieldNames) {
  return fieldNames
    .map((f) => `${f}=${normalizeValue(pk[f])}`)
    .join('|');
}

/** Entity names as MJ resolves them: case does not distinguish two entities. */
function entityKey(name) {
  return name ? name.trim().toLowerCase() : name;
}

function generatedKeys(dir) {
  const folder = path.join(generatedRoot, dir);
  const keys = new Set();
  const fieldNames = new Set();
  if (!fs.existsSync(folder)) return { keys, fieldNames: [] };
  for (const name of fs.readdirSync(folder)) {
    if (!name.endsWith('.json') || name === '.mj-sync.json') continue;
    const data = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
    const rows = Array.isArray(data) ? data : data.records || data.items || [];
    for (const row of rows) {
      const pk = row?.primaryKey;
      if (!pk || typeof pk !== 'object') continue;
      const names = Object.keys(pk);
      for (const n of names) fieldNames.add(n);
      if (names.length === 0) continue;
      const ordered = [...names].sort();
      const key = canonKey(pk, ordered);
      if (ordered.every((f) => normalizeValue(pk[f]) !== null)) keys.add(key);
    }
  }
  return { keys, fieldNames: [...fieldNames].sort() };
}

/** Every primaryKey declared anywhere in the sync trees, nested related records included (RULE 2). */
function declaredKeys() {
  const keys = new Set();
  const visit = (node) => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (!node || typeof node !== 'object') return;
    const pk = node.primaryKey;
    if (pk && typeof pk === 'object' && !Array.isArray(pk)) {
      const ordered = Object.keys(pk).sort();
      if (ordered.length && ordered.every((f) => normalizeValue(pk[f]) !== null)) keys.add(canonKey(pk, ordered));
    }
    for (const value of Object.values(node)) visit(value);
  };
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.json') && entry.name !== '.mj-sync.json') {
        visit(JSON.parse(fs.readFileSync(full, 'utf8')));
      }
    }
  };
  for (const tree of SYNC_TREES) {
    const folder = path.join(rootDir, tree);
    if (fs.existsSync(folder)) walk(folder);
  }
  return keys;
}

function entityNameFor(dir) {
  const p = path.join(generatedRoot, dir, '.mj-sync.json');
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8')).entity || null;
}

const syncSqlFiles = fs
  .readdirSync(migrationsDir)
  .filter((f) => /Metadata_?Sync/i.test(f) && f.endsWith('.sql'))
  .map((f) => path.join(migrationsDir, f))
  .sort();

if (syncSqlFiles.length === 0) {
  console.error('❌ No Metadata_Sync migration files in migrations/');
  process.exit(1);
}

const pkFieldsByEntity = new Map();
const treeKeysByDir = new Map();
for (const dir of loomDirs) {
  const entity = entityNameFor(dir);
  const { keys, fieldNames } = generatedKeys(dir);
  treeKeysByDir.set(dir, { entity, keys, fieldNames });
  if (entity && fieldNames.length) {
    const existing = pkFieldsByEntity.get(entityKey(entity)) || new Set();
    for (const f of fieldNames) existing.add(f);
    pkFieldsByEntity.set(entityKey(entity), existing);
  }
}

const saveRe = /^-- Save (.+?)(?: \([^)]+\))?\s*$/;
const assignRe = /^\s*@([A-Za-z][A-Za-z0-9]*)_([A-Za-z0-9]+) = (?:N)?'([^']*)'/;
const assignNumRe = /^\s*@([A-Za-z][A-Za-z0-9]*)_([A-Za-z0-9]+) = (-?[0-9]+(?:\.[0-9]+)?)(?:\s|$)/;
const execArgVarRe = /@([A-Za-z][A-Za-z0-9]*)\s*=\s*@([A-Za-z][A-Za-z0-9_]*)/g;
const execArgLitRe = /@([A-Za-z][A-Za-z0-9]*)\s*=\s*N?'([^']*)'/g;
const deleteRe = /^\s*DELETE FROM \[[^\]]+\]\.\[[^\]]+\] WHERE \[ID\] IN \((.*)\)\s*;?\s*$/i;
const quotedUuidRe = /'([0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12})'/g;

function resetBlock(state) {
  state.vars = new Map();
  state.execArgs = new Map();
  state.execArgVars = [];
  state.sawExec = false;
}

function flushBlock(state, byEntity) {
  if (!state.entity || !state.sawExec) {
    resetBlock(state);
    return;
  }
  const pkFields = [...(pkFieldsByEntity.get(entityKey(state.entity)) || [])].sort();
  if (pkFields.length === 0) {
    resetBlock(state);
    return;
  }
  const args = new Map(state.execArgs);
  for (const [param, varName] of state.execArgVars) {
    const resolved = state.vars.get(varName) ?? state.vars.get(varName.replace(/^@/, ''));
    if (resolved !== undefined) args.set(param, resolved);
  }
  const pk = {};
  let complete = true;
  for (const f of pkFields) {
    const val = args.has(f) ? args.get(f) : null;
    if (val === null || val === undefined) {
      complete = false;
      break;
    }
    pk[f] = val;
  }
  if (complete) {
    const key = entityKey(state.entity);
    if (!byEntity.has(key)) byEntity.set(key, new Set());
    byEntity.get(key).add(canonKey(pk, pkFields));
  }
  resetBlock(state);
}

/** A seed's DELETE by id removes the row from whatever entity inserted it, in seed order (RULE 2). */
function applyDelete(line, byEntity) {
  const match = line.match(deleteRe);
  if (!match) return 0;
  let removed = 0;
  quotedUuidRe.lastIndex = 0;
  let m;
  while ((m = quotedUuidRe.exec(match[1]))) {
    const key = `ID=${normalizeValue(m[1])}`;
    for (const keys of byEntity.values()) if (keys.delete(key)) removed++;
  }
  return removed;
}

async function loadInsertedKeys() {
  const byEntity = new Map();
  let deleted = 0;
  for (const file of syncSqlFiles) {
    const rl = readline.createInterface({
      input: fs.createReadStream(file),
      crlfDelay: Infinity,
    });
    const state = {
      entity: null,
      vars: new Map(),
      execArgs: new Map(),
      execArgVars: [],
      sawExec: false,
    };
    resetBlock(state);
    for await (const raw of rl) {
      const line = raw;
      const save = line.match(saveRe);
      if (save) {
        flushBlock(state, byEntity);
        state.entity = save[1].trim();
        continue;
      }
      if (line.startsWith('GO') || line.startsWith('-- SQL Logging') || line.startsWith('-- Split part')) {
        flushBlock(state, byEntity);
        state.entity = null;
        continue;
      }
      if (deleteRe.test(line)) {
        flushBlock(state, byEntity);
        state.entity = null;
        deleted += applyDelete(line, byEntity);
        continue;
      }
      const assign = line.match(assignRe) || line.match(assignNumRe);
      if (assign) {
        const field = assign[1];
        const suffix = assign[2];
        const value = normalizeValue(assign[3]);
        state.vars.set(`${field}_${suffix}`, value);
        state.vars.set(`@${field}_${suffix}`, value);
      }
      if (/\bEXEC\b/i.test(line)) {
        state.sawExec = true;
      }
      if (state.sawExec) {
        execArgVarRe.lastIndex = 0;
        let m;
        while ((m = execArgVarRe.exec(line))) {
          state.execArgVars.push([m[1], m[2]]);
        }
        execArgLitRe.lastIndex = 0;
        while ((m = execArgLitRe.exec(line))) {
          state.execArgs.set(m[1], normalizeValue(m[2]));
        }
      }
    }
    flushBlock(state, byEntity);
  }
  return { byEntity, deleted };
}

const { byEntity, deleted } = await loadInsertedKeys();
const declared = declaredKeys();

let failed = 0;
console.log(`🔍 Sync ID parity: ${loomDirs.length} loom directories vs ${syncSqlFiles.length} Metadata_Sync file(s)`);
if (deleted) console.log(`  (${deleted} inserted key(s) removed again by a later seed's DELETE)`);

for (const dir of loomDirs) {
  const meta = treeKeysByDir.get(dir);
  const entity = meta?.entity;
  if (!entity) {
    console.error(`❌ ${dir}: missing generated/${dir}/.mj-sync.json entity`);
    failed++;
    continue;
  }
  const tree = meta.keys;
  const inserted = byEntity.get(entityKey(entity)) || new Set();
  if (tree.size === 0) {
    failed++;
    console.error(
      `❌ ${dir} (${entity}): zero primary keys in generated/ (pk fields: ${meta.fieldNames.join(', ') || 'none'})`,
    );
    continue;
  }
  const outside = [...inserted].filter((id) => !tree.has(id));
  const ownedElsewhere = outside.filter((id) => declared.has(id));
  const unowned = outside.filter((id) => !declared.has(id));
  const serverCreated = ownership.directories[dir]?.serverCreatedRows;
  const extra = serverCreated ? [] : unowned;
  const missing = [...tree].filter((id) => !inserted.has(id));
  if ('seedDeferred' in ownership.directories[dir]) {
    const reason = ownership.directories[dir].seedDeferred;
    if (typeof reason !== 'string' || reason.trim() === '') {
      failed++;
      console.error(`❌ ${dir}: data/ownership.json names seedDeferred without a reason, so the deferral is not honoured`);
      continue;
    }
    if (missing.length === 0) {
      failed++;
      console.error(
        `❌ ${dir} (${entity}): deferred in data/ownership.json (seedDeferred) but every key already ships — remove the entry`,
      );
      continue;
    }
    if (extra.length === 0) {
      console.log(
        `  ⚠️  ${dir} (${entity}): ${missing.length} of ${tree.size} keys deferred from this release's seed — ${reason.trim()}`,
      );
      continue;
    }
  }
  if (extra.length === 0 && missing.length === 0) {
    const notes = [];
    if (ownedElsewhere.length) notes.push(`${ownedElsewhere.length} more declared by another directory`);
    if (serverCreated && unowned.length) notes.push(`${unowned.length} written by the app's server: ${serverCreated}`);
    console.log(
      `  ✓ ${dir} (${entity}): ${tree.size} keys [${meta.fieldNames.join(', ')}]${notes.length ? ` — ${notes.join('; ')}` : ''}`,
    );
    continue;
  }
  failed++;
  console.error(
    `❌ ${dir} (${entity}): generated=${tree.size} inserted=${inserted.size} extra=${extra.length} missing=${missing.length}`,
  );
  if (extra.length) console.error(`   extra sample: ${extra.slice(0, 3).join(', ')}`);
  if (missing.length) console.error(`   missing sample: ${missing.slice(0, 3).join(', ')}`);
}

if (failed) {
  console.error(`\n❌ Sync ID parity failed for ${failed} loom director${failed === 1 ? 'y' : 'ies'}.`);
  process.exit(1);
}

console.log('\n✅ Metadata_Sync inserted ID sets match generated/ for every loom directory.');
process.exit(0);

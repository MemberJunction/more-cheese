import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateMoreCheeseWorkflows } from '../scripts/validate-workflows.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');

test('1. More Cheese workflows metadata, vertical TB layout, Nunjucks templates, and canonical ICF fixtures pass validation', () => {
  const result = validateMoreCheeseWorkflows(REPO_ROOT);
  assert.equal(result.valid, true, result.errors.join('\n'));
  assert.equal(result.summary.flowWorkflows, 6);
  assert.equal(result.summary.diagramOverlays, 6);
  assert.equal(result.summary.diagramGroups, 18);
  assert.equal(result.summary.diagramAnnotations, 12);
  assert.equal(result.summary.totalSteps, 46);
  assert.equal(result.summary.totalPaths, 43);
  assert.equal(result.summary.prompts, 7);
  assert.equal(result.summary.templates, 7);
  assert.equal(result.summary.scheduledJobs, 2);
  assert.equal(result.summary.previewFixtures, 6);
  assert.equal(result.summary.libraryDiagrams, 3);
  assert.equal(result.summary.libraryDiagramNodes, 34);
  assert.equal(result.summary.libraryDiagramEdges, 34);
  assert.equal(result.summary.libraryDiagramAnnotations, 10);
});

test('2. @mj-biz-apps/more-cheese-server exports ICF workflow catalog and loads packaged Safe Preview fixtures', async () => {
  const distWorkflows = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'icf-workflows.js');
  const distIndex = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'index.js');
  const distIndexDts = path.join(REPO_ROOT, 'packages', 'Server', 'dist', 'index.d.ts');
  assert.equal(fs.existsSync(distWorkflows), true, `Expected built workflows module at ${distWorkflows}`);
  assert.equal(fs.existsSync(distIndex), true, `Expected built server index at ${distIndex}`);
  assert.equal(fs.existsSync(distIndexDts), true, `Expected built server declarations at ${distIndexDts}`);

  // Verify index.js and index.d.ts re-export ./icf-workflows.js without triggering @memberjunction/server config bootstrap
  assert.match(fs.readFileSync(distIndex, 'utf8'), /export \* from '\.\/icf-workflows\.js';/);
  assert.match(fs.readFileSync(distIndexDts, 'utf8'), /export \* from '\.\/icf-workflows\.js';/);

  const packagedFixtures = path.join(REPO_ROOT, 'packages', 'Server', 'workflow-fixtures', 'icf-preview-fixtures.json');
  assert.equal(fs.existsSync(packagedFixtures), true, `Expected packaged workflow fixtures at ${packagedFixtures}`);

  const wfModule = await import(pathToFileURL(distWorkflows).href);
  assert.equal(Array.isArray(wfModule.ICF_WORKFLOW_CATALOG), true);
  assert.equal(wfModule.ICF_WORKFLOW_CATALOG.length, 6);

  const bundle = wfModule.LoadMoreCheeseWorkflowFixtures();
  assert.equal(bundle.schemaVersion, 1);
  assert.equal(bundle.workflows.length, 6);

  for (const entry of wfModule.ICF_WORKFLOW_CATALOG) {
    const byCode = wfModule.FindMoreCheeseWorkflowFixture(entry.Code, bundle);
    const byId = wfModule.FindMoreCheeseWorkflowFixture(entry.AgentID, bundle);
    assert.ok(byCode, `Missing fixture for ${entry.Code}`);
    assert.ok(byId, `Missing fixture for ${entry.AgentID}`);
    assert.equal(byCode.agentId.toUpperCase(), entry.AgentID.toUpperCase());
  }
});

test('3. Packaged npm tarball ships workflow-fixtures/icf-preview-fixtures.json and resolves outside git checkout', async () => {
  const serverPkgDir = path.join(REPO_ROOT, 'packages', 'Server');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'more-cheese-wf-tarball-'));
  try {
    const packStdout = execFileSync('npm', ['pack', '--pack-destination', tmpRoot], {
      cwd: serverPkgDir,
      encoding: 'utf8',
    }).trim();
    const tgzName = packStdout.split('\n').pop().trim();
    const tgzPath = path.join(tmpRoot, tgzName);
    assert.ok(fs.existsSync(tgzPath), `Expected packed tarball at ${tgzPath}`);

    const installedPkgDir = path.join(tmpRoot, 'host-app', 'node_modules', '@mj-biz-apps', 'more-cheese-server');
    fs.mkdirSync(installedPkgDir, { recursive: true });
    execFileSync('tar', ['-xzf', tgzPath, '--strip-components=1', '-C', installedPkgDir]);

    for (const rel of [
      'workflow-fixtures/icf-preview-fixtures.json',
      'dist/icf-workflows.js',
      'dist/icf-workflows.d.ts',
    ]) {
      assert.ok(fs.existsSync(path.join(installedPkgDir, rel)), `Tarball missing required packaged file '${rel}'`);
    }

    const pkgWfMod = await import(pathToFileURL(path.join(installedPkgDir, 'dist', 'icf-workflows.js')).href);
    const resolvedPath = pkgWfMod.GetMoreCheeseWorkflowFixturePath();
    assert.equal(
      fs.realpathSync(resolvedPath),
      fs.realpathSync(path.join(installedPkgDir, 'workflow-fixtures', 'icf-preview-fixtures.json')),
      'Published package must resolve its own packaged workflow-fixtures/icf-preview-fixtures.json',
    );

    const bundle = pkgWfMod.LoadMoreCheeseWorkflowFixtures();
    assert.equal(bundle.workflows.length, 6);
    assert.ok(pkgWfMod.FindMoreCheeseWorkflowFixture('MC-2', bundle));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

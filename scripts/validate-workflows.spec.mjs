import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseMoreCheeseGeneratedEntities,
  validateErSemanticModelSchema,
  validateLibraryDiagramDocument,
  validateMoreCheeseWorkflows,
  validateNunjucksTemplateSyntax,
  validateWorkflowDiagramOverlay,
} from './validate-workflows.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');

function makeTempFixtureTree(mutator = null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-wf-gate-'));
  fs.cpSync(path.join(REPO_ROOT, 'metadata'), path.join(dir, 'metadata'), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, 'data', 'workflows'), path.join(dir, 'data', 'workflows'), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, 'data', 'domain.json'), path.join(dir, 'data', 'domain.json'));
  fs.cpSync(
    path.join(REPO_ROOT, 'packages', 'Entities', 'src', 'generated', 'entities'),
    path.join(dir, 'packages', 'Entities', 'src', 'generated', 'entities'),
    { recursive: true },
  );
  if (mutator) mutator(dir);
  return dir;
}

test('committed More Cheese workflows, Nunjucks templates, schedules, and Safe Preview fixtures pass gate', () => {
  const result = validateMoreCheeseWorkflows(REPO_ROOT);
  assert.equal(result.valid, true, `Expected valid workflows, got errors:\n${result.errors.join('\n')}`);
  assert.equal(result.summary.flowWorkflows, 6);
  assert.equal(result.summary.diagramOverlays, 6);
  assert.equal(result.summary.diagramGroups, 18);
  assert.equal(result.summary.diagramAnnotations, 12);
  assert.equal(result.summary.scheduledJobs, 2);
  assert.equal(result.summary.previewFixtures, 6);
  assert.equal(result.summary.templates, 7);
  assert.equal(result.summary.libraryDiagrams, 5);
  assert.equal(result.summary.libraryDiagramNodes, 46);
  assert.equal(result.summary.libraryDiagramEdges, 37);
  assert.equal(result.summary.libraryDiagramAnnotations, 12);
});

test('Nunjucks syntax validator catches unclosed tags, mismatched blocks, and nested delimiters', () => {
  assert.deepEqual(validateNunjucksTemplateSyntax('Hello {{ _CURRENT_PAYLOAD }} {% if ok %}yes{% endif %}', 'ok'), []);
  assert.ok(validateNunjucksTemplateSyntax('Broken {{ unclosed', 't1').some((e) => e.includes('unclosed')));
  assert.ok(validateNunjucksTemplateSyntax('{% if a %}body', 't2').some((e) => e.includes('unclosed block')));
  assert.ok(validateNunjucksTemplateSyntax('{% if a %}{% endfor %}', 't3').some((e) => e.includes('mismatched')));
  assert.ok(validateNunjucksTemplateSyntax('Bad {{ foo {{ bar }} }}', 't4').some((e) => e.includes('nested unescaped')));
});

test('violation: broken Nunjucks template syntax fails validation gate', () => {
  const dir = makeTempFixtureTree((root) => {
    const tpl = path.join(root, 'metadata/prompts/templates/workflows/icf-sponsor-roi-brief.template.md');
    fs.appendFileSync(tpl, '\n{% if broken_block %}missing endif\n');
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('unclosed block')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('violation: cycle, dangling target, and overlapping step cards fail validation gate', () => {
  const dir = makeTempFixtureTree((root) => {
    const wfPath = path.join(root, 'metadata/agents/.mc1-platinum-sponsor-lifecycle-workflow.json');
    const data = JSON.parse(fs.readFileSync(wfPath, 'utf8'));
    const steps = data[0].relatedEntities['MJ: AI Agent Steps'];
    // Overlap step 1 onto step 0
    steps[1].fields.PositionX = steps[0].fields.PositionX;
    steps[1].fields.PositionY = steps[0].fields.PositionY;
    // Point last step back to first step (cycle)
    steps[steps.length - 1].relatedEntities = {
      'MJ: AI Agent Step Paths': [
        {
          primaryKey: { ID: '11111111-2222-4333-8444-555555555555' },
          fields: {
            OriginStepID: '@parent:ID',
            DestinationStepID: '@lookup:MJ: AI Agent Steps.Name=Load Sponsor Deal Context&AgentID=@parent:AgentID',
            Condition: null,
            Priority: 100,
            Description: 'Loop back',
          },
        },
      ],
    };
    fs.writeFileSync(wfPath, JSON.stringify(data, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('overlapping step cards')));
    assert.ok(result.errors.some((e) => e.includes('cycle detected')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('violation: invalid Decision condition reference and non-ICF email or secret marker fail gate', () => {
  const dir = makeTempFixtureTree((root) => {
    const wfPath = path.join(root, 'metadata/agents/.mc5-executive-inbox-vip-triage-workflow.json');
    const data = JSON.parse(fs.readFileSync(wfPath, 'utf8'));
    const decisionStep = data[0].relatedEntities['MJ: AI Agent Steps'][1];
    decisionStep.relatedEntities['MJ: AI Agent Step Paths'][0].fields.Condition =
      "decisions.inboxRoute.lane.probability === 'vip_sponsor_board'";
    decisionStep.fields.Description = 'Escalate to jane@external-corp.invalid with client-secret';
    fs.writeFileSync(wfPath, JSON.stringify(data, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes("invalid field 'probability'")));
    assert.ok(result.errors.some((e) => e.includes('non-ICF email')));
    assert.ok(result.errors.some((e) => e.includes('forbidden secret/credential marker')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('violation: Safe Preview fixture with unknown step ID fails gate', () => {
  const dir = makeTempFixtureTree((root) => {
    const fxPath = path.join(root, 'data/workflows/icf-preview-fixtures.json');
    const bundle = JSON.parse(fs.readFileSync(fxPath, 'utf8'));
    bundle.workflows[0].stepFixtures['AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE'] = { bogus: true };
    fs.writeFileSync(fxPath, JSON.stringify(bundle, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('is not a step')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('violation: squished horizontal spacing, 1-word connector labels, or verbose edge label paragraphs fail visual SOP gate', () => {
  const dir = makeTempFixtureTree((root) => {
    const wfPath = path.join(root, 'metadata/agents/.mc1-platinum-sponsor-lifecycle-workflow.json');
    const data = JSON.parse(fs.readFileSync(wfPath, 'utf8'));
    const steps = data[0].relatedEntities['MJ: AI Agent Steps'];
    // Collapse step 1 onto the same Y row as step 0 (squished horizontal)
    steps[1].fields.PositionY = steps[0].fields.PositionY;
    steps[1].fields.PositionX = steps[0].fields.PositionX + 300;
    // Stuff a verbose paragraph onto step 0's connector label
    steps[0].relatedEntities['MJ: AI Agent Step Paths'][0].fields.Description =
      'This is an overly verbose paragraph explaining why this connector runs next';
    // Shrink step 1's connector label down to a single word
    steps[1].relatedEntities['MJ: AI Agent Step Paths'][0].fields.Description = 'Ready';
    fs.writeFileSync(wfPath, JSON.stringify(data, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('vertical top-to-bottom spacing')));
    assert.ok(result.errors.some((e) => e.includes('keep edge pills crisp')));
    assert.ok(result.errors.some((e) => e.includes('must contain at least 2 words')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('violation: ampersand inside @lookup value fails MetadataSync compatibility gate', () => {
  const dir = makeTempFixtureTree((root) => {
    const mc1Path = path.join(root, 'metadata', 'agents', '.mc1-platinum-sponsor-lifecycle-workflow.json');
    const mc1 = JSON.parse(fs.readFileSync(mc1Path, 'utf8'));
    mc1[0].fields.CategoryID = '@lookup:MJ: AI Agent Categories.Name=ICF Sponsorship & Revenue';
    fs.writeFileSync(mc1Path, JSON.stringify(mc1, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes("MetadataSync splits on '&'")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('violation: unsupported ForEach LoopBodyType Prompt fails runtime compatibility gate', () => {
  const dir = makeTempFixtureTree((root) => {
    const mc6Path = path.join(root, 'metadata', 'agents', '.mc6-at-risk-member-renewal-rescue-workflow.json');
    const mc6 = JSON.parse(fs.readFileSync(mc6Path, 'utf8'));
    const loopStep = mc6[0].relatedEntities['MJ: AI Agent Steps'].find((s) => s.fields.StepType === 'ForEach');
    loopStep.fields.LoopBodyType = 'Prompt';
    fs.writeFileSync(mc6Path, JSON.stringify(mc6, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes("ForEach LoopBodyType 'Prompt' is unsupported at runtime")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('violation: missing TypeConfiguration.diagram or non-TB Direction fails overlay gate', () => {
  const dir = makeTempFixtureTree((root) => {
    const mc1Path = path.join(root, 'metadata', 'agents', '.mc1-platinum-sponsor-lifecycle-workflow.json');
    const mc1 = JSON.parse(fs.readFileSync(mc1Path, 'utf8'));
    delete mc1[0].fields.TypeConfiguration;
    fs.writeFileSync(mc1Path, JSON.stringify(mc1, null, 2));

    const mc2Path = path.join(root, 'metadata', 'agents', '.mc2-reserves-sweep-board-pack-workflow.json');
    const mc2 = JSON.parse(fs.readFileSync(mc2Path, 'utf8'));
    mc2[0].fields.TypeConfiguration.diagram.Direction = 'LR';
    mc2[0].fields.TypeConfiguration.diagram.SchemaVersion = 2;
    fs.writeFileSync(mc2Path, JSON.stringify(mc2, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('must define TypeConfiguration.diagram overlay')));
    assert.ok(result.errors.some((e) => e.includes("Direction must be 'TB'")));
    assert.ok(result.errors.some((e) => e.includes('SchemaVersion must be integer 1')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('violation: uppercase UUID keys, non-decision branching shape, and geometry mirror drift fail overlay gate', () => {
  const dir = makeTempFixtureTree((root) => {
    const mc1Path = path.join(root, 'metadata', 'agents', '.mc1-platinum-sponsor-lifecycle-workflow.json');
    const mc1 = JSON.parse(fs.readFileSync(mc1Path, 'utf8'));
    const diagram = mc1[0].fields.TypeConfiguration.diagram;
    const firstStepKey = Object.keys(diagram.NodesByStepID)[0];
    diagram.NodesByStepID[firstStepKey.toUpperCase()] = diagram.NodesByStepID[firstStepKey];
    delete diagram.NodesByStepID[firstStepKey];
    const firstEdgeKey = Object.keys(diagram.EdgesByPathID)[0];
    diagram.EdgesByPathID[firstEdgeKey.toUpperCase()] = diagram.EdgesByPathID[firstEdgeKey];
    delete diagram.EdgesByPathID[firstEdgeKey];
    // Downgrade Decision step diamond to plain process + drift mirror Y
    const decisionKey = '72d0de88-e5c8-4d99-b3fd-25af48d24650';
    diagram.NodesByStepID[decisionKey].Shape = 'process';
    diagram.NodesByStepID[decisionKey].Position.Y += 12;
    fs.writeFileSync(mc1Path, JSON.stringify(mc1, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('NodesByStepID') && e.includes('must be a lowercase UUID')));
    assert.ok(result.errors.some((e) => e.includes('EdgesByPathID') && e.includes('must be a lowercase UUID')));
    assert.ok(result.errors.some((e) => e.includes("branching step must use Shape 'decision'")));
    assert.ok(result.errors.some((e) => e.includes('overlay geometry must mirror step')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('violation: hardcoded hex/oklch colors, nonexistent tokens, primitive tokens, missing annotations, and overlapping notes fail overlay gate', () => {
  const dir = makeTempFixtureTree((root) => {
    const mc3Path = path.join(root, 'metadata', 'agents', '.mc3-member-accreditation-onboarding-workflow.json');
    const mc3 = JSON.parse(fs.readFileSync(mc3Path, 'utf8'));
    const d3 = mc3[0].fields.TypeConfiguration.diagram;
    d3.GroupsByID['application-intake'].AccentToken = '#264FAF';
    d3.GroupsByID['dues-settlement'].AccentToken = '--mj-color-brand-500';
    d3.GroupsByID['welcome-followup'].AccentToken = '--mj-status-bogus';
    // Move an annotation directly on top of a phase group and embed oklch() color
    d3.AnnotationsByID['note-creamery-matching'].Position = { X: 120, Y: 120 };
    d3.AnnotationsByID['note-creamery-matching'].Text = 'Use oklch(0.62 0.19 260) for banner highlight.';
    fs.writeFileSync(mc3Path, JSON.stringify(mc3, null, 2));

    const mc6Path = path.join(root, 'metadata', 'agents', '.mc6-at-risk-member-renewal-rescue-workflow.json');
    const mc6 = JSON.parse(fs.readFileSync(mc6Path, 'utf8'));
    mc6[0].fields.TypeConfiguration.diagram.AnnotationsByID = {};
    fs.writeFileSync(mc6Path, JSON.stringify(mc6, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('hardcoded color value') && e.includes('#264FAF')));
    assert.ok(result.errors.some((e) => e.includes('hardcoded color value') && e.includes('oklch(')));
    assert.ok(result.errors.some((e) => e.includes('primitive token')));
    assert.ok(result.errors.some((e) => e.includes('--mj-status-bogus') && e.includes('allowlisted semantic MJ design token')));
    assert.ok(result.errors.some((e) => e.includes('overlaps phase group')));
    assert.ok(result.errors.some((e) => e.includes('must define at least 2 callout or sticky annotation notes')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('violation: fewer than 3 phase groups, fewer than 2 notes, diamond on non-branching step, and unapproved annotation fields fail §2.5.1/§5.9 gate', () => {
  const dir = makeTempFixtureTree((root) => {
    // Drop MC-1 down to 2 groups and 1 note, put a decision diamond on a non-branching Action step,
    // and inject unapproved Tone/Locked fields onto an annotation.
    const mc1Path = path.join(root, 'metadata', 'agents', '.mc1-platinum-sponsor-lifecycle-workflow.json');
    const mc1 = JSON.parse(fs.readFileSync(mc1Path, 'utf8'));
    const d1 = mc1[0].fields.TypeConfiguration.diagram;
    delete d1.GroupsByID['execution-launch'];
    delete d1.AnnotationsByID['note-billing-invariant'];
    d1.AnnotationsByID['note-tier-threshold'].Tone = 'warning';
    d1.AnnotationsByID['note-tier-threshold'].Locked = false;
    // Non-branching starting Action step must not use 'decision' shape
    d1.NodesByStepID['719e11c2-eb25-4128-96a0-5dc28a2bc289'].Shape = 'decision';
    // Raw DiagramGroup.AccentColor must be rejected in favor of §2.5.1 semantic AccentToken
    d1.GroupsByID['intake-context'].AccentColor = '--mj-status-info';
    fs.writeFileSync(mc1Path, JSON.stringify(mc1, null, 2));

    // Also test hwb() / color-mix() in note text on MC-2
    const mc2Path = path.join(root, 'metadata', 'agents', '.mc2-reserves-sweep-board-pack-workflow.json');
    const mc2 = JSON.parse(fs.readFileSync(mc2Path, 'utf8'));
    mc2[0].fields.TypeConfiguration.diagram.AnnotationsByID['note-schedule-cadence'].Text =
      'Tint via hwb(194 0% 0%) or color(display-p3 0.2 0.4 0.8).';
    fs.writeFileSync(mc2Path, JSON.stringify(mc2, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('must define at least 3 shaded stage/phase zone boxes')));
    assert.ok(result.errors.some((e) => e.includes('must define at least 2 callout or sticky annotation notes')));
    assert.ok(result.errors.some((e) => e.includes("non-branching Action step must not use Shape 'decision'")));
    assert.ok(result.errors.some((e) => e.includes("unsupported property 'AccentColor'")));
    assert.ok(result.errors.some((e) => e.includes("unsupported property 'Tone'")));
    assert.ok(result.errors.some((e) => e.includes("unsupported property 'Locked'")));
    assert.ok(result.errors.some((e) => e.includes('hardcoded color value') && e.includes('hwb(')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('prose number references like #1234 in annotation Text do not false-positive as hex colors', () => {
  const mc1Path = path.join(REPO_ROOT, 'metadata', 'agents', '.mc1-platinum-sponsor-lifecycle-workflow.json');
  const mc1 = JSON.parse(fs.readFileSync(mc1Path, 'utf8'));
  mc1[0].fields.TypeConfiguration.diagram.AnnotationsByID['note-tier-threshold'].Text =
    'Executive Gate: see order #1234 and batch #404 in the ICF sponsor register.';
  const direct = validateWorkflowDiagramOverlay(mc1[0], mc1[0].relatedEntities['MJ: AI Agent Steps'], 'mc1-prose');
  assert.deepEqual(direct.errors, []);
});

test('violation: third-party branding, non-ICF email, or extra denylist personal markers in diagram overlay fail cleanliness gate', () => {
  const brandA = 'Lucid' + 'chart';
  const brandB = 'Vis' + 'io';
  const prevDenylist = process.env.MORE_CHEESE_EXTRA_DENYLIST;
  process.env.MORE_CHEESE_EXTRA_DENYLIST = 'PrivateCorpMarker';
  const dir = makeTempFixtureTree((root) => {
    const mc4Path = path.join(root, 'metadata', 'agents', '.mc4-sponsor-sow-redline-esign-workflow.json');
    const mc4 = JSON.parse(fs.readFileSync(mc4Path, 'utf8'));
    mc4[0].fields.TypeConfiguration.diagram.AnnotationsByID['note-legal-fallback'].Text =
      `Exported from ${brandA} and ${brandB} for PrivateCorpMarker (owner@private-corp.invalid).`;
    fs.writeFileSync(mc4Path, JSON.stringify(mc4, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('forbidden third-party branding')));
    assert.ok(result.errors.some((e) => e.includes('denylisted marker detected')));
    assert.ok(result.errors.some((e) => e.includes('non-ICF email detected')));
  } finally {
    if (prevDenylist === undefined) delete process.env.MORE_CHEESE_EXTRA_DENYLIST;
    else process.env.MORE_CHEESE_EXTRA_DENYLIST = prevDenylist;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('pure validateWorkflowDiagramOverlay helper and CLI exit status on clean vs broken trees', () => {
  const mc5Path = path.join(REPO_ROOT, 'metadata', 'agents', '.mc5-executive-inbox-vip-triage-workflow.json');
  const mc5 = JSON.parse(fs.readFileSync(mc5Path, 'utf8'));
  const direct = validateWorkflowDiagramOverlay(mc5[0], mc5[0].relatedEntities['MJ: AI Agent Steps'], 'mc5');
  assert.deepEqual(direct.errors, []);
  assert.equal(direct.groupCount, 3);
  assert.equal(direct.annotationCount, 2);

  const scriptPath = path.join(HERE, 'validate-workflows.mjs');
  const cleanEnv = { ...process.env };
  delete cleanEnv.MORE_CHEESE_EXTRA_DENYLIST;
  const okRun = spawnSync(process.execPath, [scriptPath], { cwd: REPO_ROOT, encoding: 'utf8', env: cleanEnv });
  assert.equal(okRun.status, 0, okRun.stderr);
  assert.match(okRun.stdout, /::notice::MORE_CHEESE_EXTRA_DENYLIST is not set/);
  assert.match(okRun.stdout, /6 TB diagram overlays, 18 phase groups, 12 annotations/);
  assert.match(okRun.stdout, /5 Library Diagrams \(46 nodes, 37 edges, 12 annotations\)/);

  const badDir = makeTempFixtureTree((root) => {
    const wfPath = path.join(root, 'metadata', 'agents', '.mc1-platinum-sponsor-lifecycle-workflow.json');
    const wf = JSON.parse(fs.readFileSync(wfPath, 'utf8'));
    wf[0].fields.TypeConfiguration.diagram.GroupsByID = {};
    fs.writeFileSync(wfPath, JSON.stringify(wf, null, 2));
  });
  try {
    const failRun = spawnSync(process.execPath, [scriptPath], { cwd: badDir, encoding: 'utf8' });
    assert.equal(failRun.status, 1);
    assert.match(failRun.stderr, /must define at least 3 shaded stage\/phase zone boxes/);
  } finally {
    fs.rmSync(badDir, { recursive: true, force: true });
  }
});

test('Library Diagram validator rejects wrong SchemaVersion, dangling refs, hardcoded colors, verbose/1-word edge labels, personal data, and unlinked collection entries', () => {
  const docPath = path.join(
    REPO_ROOT,
    'metadata',
    'artifacts',
    'diagrams',
    'icf-world-cheese-cup-2026-operations-judging-flow.json',
  );
  const cleanDoc = JSON.parse(fs.readFileSync(docPath, 'utf8'));
  const cleanRes = validateLibraryDiagramDocument(cleanDoc, 'wcc-clean');
  assert.deepEqual(cleanRes.errors, []);

  // Mutate a copy with multiple SchemaVersion 2 structural & visual violations
  const broken = structuredClone(cleanDoc);
  broken.SchemaVersion = 1;
  broken.Groups[0].AccentColor = '#1E40AF';
  broken.Edges[0].Label = 'Go';
  broken.Edges[1].Label = 'This connector label is far too verbose for a clean visual pill on canvas';
  broken.Edges[2].TargetNodeID = 'nonexistent-node';
  broken.Edges[0].Waypoints = [{ X: 'bad', Y: 100 }];
  broken.Nodes[0].LayerID = 'layer-notes'; // layer mismatch with parent group
  broken.Annotations[0].Position = { X: 390, Y: 100 }; // overlaps node & group
  const brokenRes = validateLibraryDiagramDocument(broken, 'wcc-broken');
  assert.ok(brokenRes.errors.some((e) => e.includes('SchemaVersion must be integer 2')));
  assert.ok(brokenRes.errors.some((e) => e.includes('hardcoded color value')));
  assert.ok(brokenRes.errors.some((e) => e.includes('must contain at least 2 words')));
  assert.ok(brokenRes.errors.some((e) => e.includes('exceeds 36 chars / 5 words')));
  assert.ok(brokenRes.errors.some((e) => e.includes("dangling TargetNodeID 'nonexistent-node'")));
  assert.ok(brokenRes.errors.some((e) => e.includes('Waypoints must be an array of finite {X, Y} points')));
  assert.ok(brokenRes.errors.some((e) => e.includes("must match parent Group")));
  assert.ok(brokenRes.errors.some((e) => e.includes('overlaps node')));

  // Tree-level test: hash mismatch, personal data leak, and missing collection link
  const personalToken = 'Am' + 'ith';
  const companyToken = 'Blue' + ' Cyp' + 'ress';
  const dir = makeTempFixtureTree((root) => {
    const diagFile = path.join(
      root,
      'metadata',
      'artifacts',
      'diagrams',
      'icf-enterprise-architecture-creamery-data-model.json',
    );
    const d = JSON.parse(fs.readFileSync(diagFile, 'utf8'));
    d.Annotations[0].Text = `Reviewed by ${personalToken} at ${companyToken}.`;
    fs.writeFileSync(diagFile, JSON.stringify(d, null, 2));

    const colsPath = path.join(root, 'metadata', 'collections', '.icf-library-collections.json');
    const cols = JSON.parse(fs.readFileSync(colsPath, 'utf8'));
    // Unlink Diagram 1 from ICF Executive Presentations
    cols[1].relatedEntities['MJ: Collection Artifacts'] = cols[1].relatedEntities['MJ: Collection Artifacts'].filter(
      (item) => item.fields.ArtifactID !== '57E3A056-60D5-42C7-9EE5-838CCD8FA5F6',
    );
    fs.writeFileSync(colsPath, JSON.stringify(cols, null, 2));
  });
  try {
    const res = validateMoreCheeseWorkflows(dir);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('forbidden hardcoded personal/proprietary data')));
    assert.ok(res.errors.some((e) => e.includes('ContentHash mismatch')));
    assert.ok(res.errors.some((e) => e.includes('must be linked into metadata/collections/.icf-library-collections.json')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('ER schema validator compares MoreCheese & BizApps ER columns, FKs, SQL zones, and FK parent edges against generated entities and domain.json', () => {
  const mcEntities = parseMoreCheeseGeneratedEntities(REPO_ROOT);
  assert.ok(mcEntities && mcEntities.size >= 4);
  assert.equal(mcEntities.get('competitionentry')?.schema, 'morecheese_events');
  assert.equal(mcEntities.get('membercertification')?.schema, 'morecheese_learning');
  assert.equal(mcEntities.get('memberprofile')?.schema, 'morecheese_members');
  assert.equal(mcEntities.get('organizationprofile')?.schema, 'morecheese_members');

  const erPath = path.join(
    REPO_ROOT,
    'metadata',
    'artifacts',
    'diagrams',
    'icf-enterprise-architecture-creamery-data-model.json',
  );
  const cleanEr = JSON.parse(fs.readFileSync(erPath, 'utf8'));
  assert.deepEqual(validateErSemanticModelSchema(cleanEr, REPO_ROOT, 'er-clean'), []);

  // Inject nonexistent MoreCheese columns, wrong FK badges, wrong SQL zone, wrong FK parent edge, and wrong BizApps columns
  const brokenEr = structuredClone(cleanEr);
  brokenEr.SemanticModel.Entities['ent-competition-entry'].push(
    { Name: 'MemberProfileID', Type: 'uniqueidentifier', FK: true },
    { Name: 'Score', Type: 'decimal(5,2)' },
  );
  brokenEr.SemanticModel.Entities['ent-member-cert'].push({ Name: 'AwardedDate', Type: 'date' });
  brokenEr.SemanticModel.Entities['ent-member-profile'].push({ Name: 'CheeseFocus', Type: 'nvarchar(100)' });
  brokenEr.SemanticModel.Entities['ent-org-profile'].push({ Name: 'AccreditationTier', Type: 'nvarchar(64)' });
  brokenEr.SemanticModel.Entities['ent-payment'].push({ Name: 'OrderHeaderID', Type: 'uniqueidentifier', FK: true });
  brokenEr.SemanticModel.Entities['ent-order-header'].push({ Name: 'PersonID', Type: 'uniqueidentifier', FK: true });
  brokenEr.SemanticModel.Entities['ent-election'].push({ Name: 'CommitteeID', Type: 'uniqueidentifier', FK: true });

  // Wrong FK badge & wrong SQL zone on Competition Entry
  const ceNode = brokenEr.Nodes.find((n) => n.ID === 'ent-competition-entry');
  ceNode.Badges = [{ Label: 'FK', Value: 'MemberProfileID', Tone: 'warning' }];
  ceNode.GroupID = 'zone-morecheese-members';

  // Wrong FK parent edge: MemberProfile -> CompetitionEntry (real parent is Common: Person)
  const e5 = brokenEr.Edges.find((e) => e.ID === 'e-er-5');
  e5.SourceNodeID = 'ent-member-profile';

  const erErrors = validateErSemanticModelSchema(brokenEr, REPO_ROOT, 'er-broken');
  assert.ok(erErrors.some((e) => e.includes("column 'MemberProfileID' does not exist")));
  assert.ok(erErrors.some((e) => e.includes("column 'Score' does not exist")));
  assert.ok(erErrors.some((e) => e.includes("column 'AwardedDate' does not exist")));
  assert.ok(erErrors.some((e) => e.includes("column 'CheeseFocus' does not exist")));
  assert.ok(erErrors.some((e) => e.includes("column 'AccreditationTier' does not exist")));
  assert.ok(erErrors.some((e) => e.includes("FK badge 'MemberProfileID' is not a valid foreign key")));
  assert.ok(erErrors.some((e) => e.includes("instead of schema 'morecheese_events'")));
  assert.ok(erErrors.some((e) => e.includes("solid FK edge 'Member Profile' -> 'Competition Entry'")));
  assert.ok(erErrors.some((e) => e.includes("column 'OrderHeaderID' does not exist")));
  assert.ok(erErrors.some((e) => e.includes("column 'PersonID' does not exist")));
  assert.ok(erErrors.some((e) => e.includes("column 'CommitteeID' does not exist")));
});

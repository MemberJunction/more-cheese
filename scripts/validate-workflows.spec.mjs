import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  validateMoreCheeseWorkflows,
  validateNunjucksTemplateSyntax,
} from './validate-workflows.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');

function makeTempFixtureTree(mutator = null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-wf-gate-'));
  fs.cpSync(path.join(REPO_ROOT, 'metadata'), path.join(dir, 'metadata'), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, 'data', 'workflows'), path.join(dir, 'data', 'workflows'), { recursive: true });
  if (mutator) mutator(dir);
  return dir;
}

test('committed More Cheese workflows, Nunjucks templates, schedules, and Safe Preview fixtures pass gate', () => {
  const result = validateMoreCheeseWorkflows(REPO_ROOT);
  assert.equal(result.valid, true, `Expected valid workflows, got errors:\n${result.errors.join('\n')}`);
  assert.equal(result.summary.flowWorkflows, 6);
  assert.equal(result.summary.scheduledJobs, 2);
  assert.equal(result.summary.previewFixtures, 6);
  assert.equal(result.summary.templates, 7);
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

test('violation: squished horizontal spacing or verbose edge label paragraphs fail visual SOP gate', () => {
  const dir = makeTempFixtureTree((root) => {
    const wfPath = path.join(root, 'metadata/agents/.mc1-platinum-sponsor-lifecycle-workflow.json');
    const data = JSON.parse(fs.readFileSync(wfPath, 'utf8'));
    const steps = data[0].relatedEntities['MJ: AI Agent Steps'];
    // Collapse step 1 onto the same Y row as step 0 (squished horizontal)
    steps[1].fields.PositionY = steps[0].fields.PositionY;
    steps[1].fields.PositionX = steps[0].fields.PositionX + 300;
    // Stuff a verbose paragraph onto the connector label
    steps[0].relatedEntities['MJ: AI Agent Step Paths'][0].fields.Description =
      'This is an overly verbose paragraph explaining why this connector runs next';
    fs.writeFileSync(wfPath, JSON.stringify(data, null, 2));
  });
  try {
    const result = validateMoreCheeseWorkflows(dir);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('vertical top-to-bottom spacing')));
    assert.ok(result.errors.some((e) => e.includes('keep edge pills crisp')));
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

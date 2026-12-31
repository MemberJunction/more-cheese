#!/usr/bin/env node
/**
 * Unit tests for `scripts/seed-web-studio-icf.mjs` (pure world generation — no DB required).
 *
 * Covers all three running ICF split tests: the two 2-arm tests (congress, renewal) and the
 * 6-arm (A–F) World Cheese Awards 2027 entry-funnel experiment, plus parity between the
 * declarative `config/` records and the seed script's ICF_WORLD.
 */
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AdaptiveArmShares,
  BuildICFSnapshotRows,
  BuildICFTraffic,
  ComputeArmStatistics,
  CountICFGoalOutcomes,
  DeterministicUUID,
  EventMatchesICFGoal,
  FindMissingICFConfigIDs,
  GuardrailStatus,
  ICF_DOMAIN,
  ICF_WORLD,
  IsAttributableICFEvent,
  RequiredICFConfigIDs,
} from './seed-web-studio-icf.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DAY_MS = 86_400_000;
const NOW = Date.UTC(2026, 11, 16, 18, 0, 0);
const REFS = {
  pagesEntityID: '11111111-1111-4111-8111-111111111111',
  usersEntityID: '22222222-2222-4222-8222-222222222222',
  userIdsByEmail: {
    'm.ashdown@morecheese.example': 'C5045DB1-5FA7-5B3F-820E-2F9A9355643B',
  },
};
const AWARDS = ICF_WORLD.tests.awards;
const AWARDS_PAGE_ID = 'EF184383-8C44-55DD-999C-4ED4A3CE06F2';
/**
 * sha256(JSON) of the congress/renewal rows the pre-6-arm seed (merged in #173) builds for this
 * NOW/REFS — visitors, assignments, events. Captured from that version of the script; the 6-arm
 * work must reproduce them exactly.
 */
const LEGACY_FINGERPRINT = {
  visitors: 'ac5b25fcef58b5ab455b03891a62b354b999480f8ac4e51db7b4eaf8b4980422',
  assignments: 'dda3f43d8d2ba69c8c7dc6068fcb4c9a4345ff597263746c173d93fd90dca86f',
  events: '51f9cce8ff36aa9cc0d78b0b005df64c5242f4f62a214e61734694d3dbc5cb19',
};
/** Expected strict descending order of the 6 awards arms — by conversion rate and by allocation. */
const AWARDS_ORDER = ['B', 'C', 'D', 'E', 'A', 'F'];

const readConfig = (dir, file) => JSON.parse(readFileSync(join(REPO_ROOT, 'config', dir, file), 'utf8'));
const readSpec = (specRef) => JSON.parse(readFileSync(join(REPO_ROOT, 'config', 'page-versions', specRef.replace(/^@file:/, '')), 'utf8'));
const props = (evt) => (evt.Properties ? JSON.parse(evt.Properties) : {});
/** The Published page version (and its spec) for a test's page. */
function publishedVersionFor(testCfg) {
  const pageID = ICF_WORLD.pages[testCfg.PageKey].ID;
  const rec = readConfig('page-versions', '.page-versions.json').find((r) => r.fields.PageID === pageID && r.fields.Status === 'Published');
  return { fields: rec.fields, spec: readSpec(rec.fields.SpecJSON) };
}

// One build shared by the read-only assertions (the world is ~24k events).
const TRAFFIC = BuildICFTraffic(NOW, REFS);
const OUTCOMES = CountICFGoalOutcomes(TRAFFIC);
/** Visitor IDs touched by the awards test (assignments or awards-stamped events, incl. crawlers). */
const AWARDS_VISITOR_IDS = new Set([
  ...TRAFFIC.Assignments.filter((a) => a.SplitTestID === AWARDS.ID).map((a) => a.VisitorID),
  ...TRAFFIC.Events.filter((e) => e.SplitTestID === AWARDS.ID).map((e) => e.VisitorID),
]);

function assertStrictlyDescending(valuesByKey, order, label) {
  for (let i = 1; i < order.length; i++) {
    const [hi, lo] = [order[i - 1], order[i]];
    assert.ok(valuesByKey[hi] > valuesByKey[lo], `${label}: ${hi} (${valuesByKey[hi]}) should exceed ${lo} (${valuesByKey[lo]})`);
  }
}

test('DeterministicUUID produces stable uppercase v5-shaped UUIDs', () => {
  const a = DeterministicUUID('brand:icf');
  const b = DeterministicUUID('brand:icf');
  assert.equal(a, b);
  assert.match(a, /^[0-9A-F]{8}-[0-9A-F]{4}-5[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/);
  assert.equal(DeterministicUUID('page:awards-2027'), AWARDS_PAGE_ID);
  assert.equal(AWARDS.ID, DeterministicUUID('split-test:awards-2027-entry-funnel'));
  for (const key of ['A', 'B', 'C', 'D', 'E', 'F']) {
    assert.equal(AWARDS.Variants.find((v) => v.Key === key).ID, DeterministicUUID(`split-test-variant:awards:${key}`));
  }
});

test('BuildICFTraffic is deterministic and free of personal PII domains', () => {
  const again = BuildICFTraffic(NOW, REFS);
  assert.deepEqual(TRAFFIC, again);
  assert.ok(TRAFFIC.Visitors.length > 8000);
  assert.ok(TRAFFIC.Assignments.length > 8000);
  assert.ok(TRAFFIC.Events.length > 20000);
  assert.equal(new Set(TRAFFIC.Events.map((e) => e.ID)).size, TRAFFIC.Events.length);
  assert.equal(new Set(TRAFFIC.Visitors.map((v) => v.ID)).size, TRAFFIC.Visitors.length);
  assert.equal(new Set(TRAFFIC.Assignments.map((a) => a.ID)).size, TRAFFIC.Assignments.length);
  assert.equal(new Set(TRAFFIC.Assignments.map((a) => `${a.SplitTestID}:${a.SubjectKey}`)).size, TRAFFIC.Assignments.length);
  assert.ok(TRAFFIC.Events.every((e) => typeof e.ID === 'string' && e.ID.length === 36));
  assert.ok(TRAFFIC.Events.every((e) => e.PageURL.startsWith(`https://${ICF_DOMAIN}/`)));

  const serialized = JSON.stringify(TRAFFIC);
  assert.equal(/b[l]ue\s*-?c[y]press/i.test(serialized), false);
  assert.equal(/\ba[m]ith\b/i.test(serialized), false);
  for (const nv of ICF_WORLD.namedVisitors) {
    assert.match(nv.Email, /@(?:morecheese\.example|(?:[a-z0-9-]+\.)?worldcheese-demo\.example)$/);
  }
  assert.ok(TRAFFIC.Events.some((e) => e.IsMachineEvent === true));
  assert.ok(TRAFFIC.Visitors.some((v) => v.TrackingConsentState === 'Denied'));
  assert.ok(TRAFFIC.Visitors.some((v) => v.TrackingConsentState === 'Unknown'));
});

test('config/ split tests, variants, goals, owners, and page links match ICF_WORLD', () => {
  const tests = readConfig('split-tests', '.split-tests.json');
  const owners = readConfig('split-tests-owner', '.split-tests-owner.json');
  const variants = readConfig('split-test-variants', '.split-test-variants.json');
  const goals = readConfig('split-test-goals', '.split-test-goals.json');
  const pages = readConfig('pages', '.pages.json');

  assert.equal(tests.length, Object.keys(ICF_WORLD.tests).length);
  for (const testCfg of Object.values(ICF_WORLD.tests)) {
    const rec = tests.find((t) => t.primaryKey.ID === testCfg.ID);
    assert.ok(rec, `${testCfg.Slug}: config split test present`);
    assert.equal(rec.fields.Slug, testCfg.Slug);
    assert.equal(rec.fields.PartitionStrategy, 'Thompson Sampling');
    assert.equal(rec.fields.Status, 'Running');
    assert.equal(rec.fields.MinSampleSizePerVariant, testCfg.MinSampleSizePerVariant);
    assert.equal(rec.fields.AttributionWindowHours, testCfg.AttributionWindowHours, `${testCfg.Slug}: AttributionWindowHours`);
    assert.equal(rec.fields.ConfidenceThreshold, testCfg.ConfidenceThreshold, `${testCfg.Slug}: ConfidenceThreshold`);
    assert.equal(rec.fields.AllocationMode, testCfg.AllocationMode, `${testCfg.Slug}: AllocationMode`);
    assert.equal(rec.fields.HoldoutPct, testCfg.HoldoutPct, `${testCfg.Slug}: HoldoutPct`);
    assert.equal(testCfg.AttributionWindowHours, 168);

    const page = ICF_WORLD.pages[testCfg.PageKey];
    const pageRec = pages.find((p) => p.primaryKey.ID === page.ID);
    assert.equal(pageRec.fields.Slug, page.Slug);
    assert.equal(pageRec.fields.SplitTestID, testCfg.ID, `${page.Slug} links to ${testCfg.Slug}`);
    const owner = owners.find((o) => o.primaryKey.ID === testCfg.ID);
    assert.equal(owner.fields.OwnerEntityID, '@lookup:MJ: Entities.Name=MJ: Pages');
    assert.equal(owner.fields.OwnerRecordID, page.ID);

    const cfgVariants = variants.filter((v) => v.fields.SplitTestID === testCfg.ID);
    assert.equal(cfgVariants.length, testCfg.Variants.length);
    assert.equal(cfgVariants.reduce((sum, v) => sum + v.fields.TrafficWeight, 0), 100, `${testCfg.Slug}: weights sum to 100`);
    for (const v of testCfg.Variants) {
      const rec = cfgVariants.find((c) => c.primaryKey.ID === v.ID);
      assert.ok(rec, `${testCfg.Slug} ${v.Key}: variant present`);
      assert.equal(rec.fields.VariantKey, v.Key);
      assert.equal(rec.fields.Name, v.Name);
      assert.equal(rec.fields.IsControl, v.IsControl);
      assert.equal(rec.fields.IsHoldout, false);
      assert.equal(rec.fields.TrafficWeight, v.TrafficWeight);
    }

    const cfgGoals = goals.filter((g) => g.fields.SplitTestID === testCfg.ID);
    assert.equal(cfgGoals.length, testCfg.Goals.length);
    for (const g of testCfg.Goals) {
      const rec = cfgGoals.find((c) => c.primaryKey.ID === g.ID);
      assert.ok(rec, `${testCfg.Slug} ${g.Name}: goal present`);
      assert.equal(rec.fields.Name, g.Name);
      assert.equal(rec.fields.GoalRole, g.Role);
      assert.equal(rec.fields.GoalKind, g.GoalKind, `${testCfg.Slug} ${g.Name}: GoalKind`);
      assert.equal(g.GoalKind, 'Engagement Event');
      assert.equal(rec.fields.Direction, g.Direction);
      assert.equal(rec.fields.GuardrailKillThreshold, g.Threshold);
      assert.equal(rec.fields.Configuration.EventType, g.EventType);
      assert.equal(rec.fields.Configuration.Channel, g.Channel);
      assert.equal(rec.fields.Configuration.Custom?.EventName ?? null, g.CustomEventName);
    }
    // Two Custom guardrails on one test must differ by Channel, or MJ's matcher conflates them.
    const custom = cfgGoals.filter((g) => g.fields.Configuration.EventType === 'Custom');
    assert.equal(new Set(custom.map((g) => g.fields.Configuration.Channel)).size, custom.length, `${testCfg.Slug}: Custom goals distinct by Channel`);
  }

  const awardsRec = tests.find((t) => t.primaryKey.ID === AWARDS.ID).fields;
  assert.equal(awardsRec.Name, 'World Cheese Awards 2027 — Entry Funnel (6-Path Experiment)');
  assert.equal(awardsRec.StartedAt, '2026-11-20T12:00:00.000Z');
  // Unowned in split-tests/ (split-tests-owner/ binds it to the page). The field is left out rather than null: MJ edge.6's
  // push refuses an explicit null that a later folder sets on the same record as conflicting values.
  assert.equal(awardsRec.OwnerEntityID ?? null, null);
  assert.equal(awardsRec.OwnerRecordID ?? null, null);
  assert.equal(ICF_WORLD.pages.awards.ID, AWARDS_PAGE_ID);
});

test('awards is a 6-arm test (A–F) with a single control A and targets ordered B > C > D > E > A > F', () => {
  assert.deepEqual(AWARDS.Variants.map((v) => v.Key), ['A', 'B', 'C', 'D', 'E', 'F']);
  assert.deepEqual(AWARDS.Variants.filter((v) => v.IsControl).map((v) => v.Key), ['A']);
  assert.equal(AWARDS.StartedDaysAgo, 26);
  assert.equal(AWARDS.PageKey, 'awards');
  const target = Object.fromEntries(AWARDS.Variants.map((v) => [v.Key, v.ConversionRate]));
  const weight = Object.fromEntries(AWARDS.Variants.map((v) => [v.Key, v.TrafficWeight]));
  assertStrictlyDescending(target, AWARDS_ORDER, 'target conversion');
  assertStrictlyDescending(weight, AWARDS_ORDER, 'TrafficWeight');
  assert.equal(AWARDS.Goals.length, 3);
});

test('AdaptiveArmShares explores uniformly on day 1 and converges on TrafficWeight by day 26', () => {
  const start = AdaptiveArmShares(AWARDS, 0);
  const end = AdaptiveArmShares(AWARDS, 1);
  for (const s of start) assert.ok(Math.abs(s - 1 / 6) < 1e-12);
  AWARDS.Variants.forEach((v, i) => assert.ok(Math.abs(end[i] - v.TrafficWeight / 100) < 1e-12));
  for (let p = 0; p <= 1; p += 0.05) {
    const shares = AdaptiveArmShares(AWARDS, p);
    assert.ok(Math.abs(shares.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  }
});

test('2-arm tests keep B beating A with P(B best) > 0.95 and healthy guardrails', () => {
  for (const testCfg of [ICF_WORLD.tests.congress, ICF_WORLD.tests.renewal]) {
    const primaryGoal = testCfg.Goals.find((g) => g.Role === 'Primary');
    const arms = OUTCOMES[testCfg.Slug][primaryGoal.Name];
    const [a, b] = arms;
    assert.ok(b.Conversions / b.Exposed > a.Conversions / a.Exposed, `${testCfg.Slug}: B should beat A`);
    const stats = ComputeArmStatistics(arms, primaryGoal.Direction, ICF_WORLD.rngSeed);
    assert.ok(stats.B.PBest > 0.95, `${testCfg.Slug}: P(B best) = ${stats.B.PBest}`);
    for (const guard of testCfg.Goals.filter((g) => g.Role === 'Guardrail')) {
      for (const arm of OUTCOMES[testCfg.Slug][guard.Name]) {
        assert.ok(arm.Conversions / arm.Exposed < guard.Threshold, `${testCfg.Slug} ${guard.Name} ${arm.Key} within threshold`);
      }
    }
  }
});

test('awards: observed conversion strictly B > C > D > E > A > F, near target, with P(B best) > 0.95', () => {
  const primary = AWARDS.Goals.find((g) => g.Role === 'Primary');
  const arms = OUTCOMES[AWARDS.Slug][primary.Name];
  assert.equal(arms.length, 6);
  const rate = Object.fromEntries(arms.map((a) => [a.Key, a.Conversions / a.Exposed]));
  assertStrictlyDescending(rate, AWARDS_ORDER, 'observed conversion');
  for (const v of AWARDS.Variants) {
    assert.ok(Math.abs(rate[v.Key] - v.ConversionRate) < 0.005, `${v.Key}: observed ${rate[v.Key]} vs target ${v.ConversionRate}`);
  }
  const stats = ComputeArmStatistics(arms, primary.Direction, ICF_WORLD.rngSeed);
  assert.ok(stats.B.PBest > 0.95, `P(B best) = ${stats.B.PBest}`);
  const others = AWARDS_ORDER.slice(1).reduce((sum, k) => sum + stats[k].PBest, 0);
  assert.ok(others < 0.05);
});

test('awards: Thompson Sampling cumulative allocation strictly B > C > D > E > A > F, every arm >= MinSampleSize', () => {
  const primary = AWARDS.Goals.find((g) => g.Role === 'Primary');
  const arms = OUTCOMES[AWARDS.Slug][primary.Name];
  const assigned = Object.fromEntries(arms.map((a) => [a.Key, a.Assigned]));
  const exposed = Object.fromEntries(arms.map((a) => [a.Key, a.Exposed]));
  assertStrictlyDescending(assigned, AWARDS_ORDER, 'assignments');
  assertStrictlyDescending(exposed, AWARDS_ORDER, 'exposed');
  const minExposed = Math.min(...Object.values(exposed));
  assert.ok(minExposed >= AWARDS.MinSampleSizePerVariant, `min exposed ${minExposed} >= ${AWARDS.MinSampleSizePerVariant}`);
  assert.ok(exposed.F >= 200, `throttled F exposed ${exposed.F} >= 200`);
});

test('awards: every arm is exposed on all 26 days, near-uniform on day 1 and winner-heavy on day 26', () => {
  const startMs = NOW - AWARDS.StartedDaysAgo * DAY_MS;
  const perDay = Object.fromEntries(AWARDS.Variants.map((v) => [v.ID, new Array(AWARDS.StartedDaysAgo).fill(0)]));
  for (const a of TRAFFIC.Assignments) {
    if (a.SplitTestID !== AWARDS.ID || !a.FirstExposedAt) continue;
    const day = Math.floor((a.AssignedAt.getTime() - startMs) / DAY_MS);
    if (day >= 0 && day < AWARDS.StartedDaysAgo) perDay[a.SplitTestVariantID][day]++;
  }
  for (const v of AWARDS.Variants) {
    perDay[v.ID].forEach((count, day) => assert.ok(count > 0, `${v.Key} exposed on day ${day + 1}`));
  }
  const byKey = (key) => perDay[AWARDS.Variants.find((v) => v.Key === key).ID];
  const day1 = AWARDS.Variants.map((v) => perDay[v.ID][0]);
  assert.ok(Math.max(...day1) / Math.min(...day1) < 1.5, `day 1 near-uniform: ${day1}`);
  const last = AWARDS.StartedDaysAgo - 1;
  assert.ok(byKey('B')[last] > 4 * byKey('F')[last], `day 26 B (${byKey('B')[last]}) dominates F (${byKey('F')[last]})`);
  assert.ok(byKey('F')[0] > byKey('F')[last], 'F is throttled over time');
});

test('awards: bounce and form-abandonment guardrails are healthy on all 6 arms, best on B and worst on F', () => {
  for (const guard of AWARDS.Goals.filter((g) => g.Role === 'Guardrail')) {
    const arms = OUTCOMES[AWARDS.Slug][guard.Name];
    assert.equal(arms.length, 6);
    const rate = Object.fromEntries(arms.map((a) => [a.Key, a.Conversions / a.Exposed]));
    for (const arm of arms) {
      assert.ok(arm.Exposed >= 100, `${guard.Name} ${arm.Key}: guardrail sample ${arm.Exposed} >= 100`);
      assert.ok(arm.Conversions > 0, `${guard.Name} ${arm.Key}: realistic non-zero rate`);
      assert.ok(rate[arm.Key] < guard.Threshold, `${guard.Name} ${arm.Key}: ${rate[arm.Key]} < ${guard.Threshold}`);
    }
    assert.equal(Object.keys(rate).reduce((lo, k) => (rate[k] < rate[lo] ? k : lo)), 'B', `${guard.Name}: B lowest`);
    assert.equal(Object.keys(rate).reduce((hi, k) => (rate[k] > rate[hi] ? k : hi)), 'F', `${guard.Name}: F highest`);
  }
});

test('awards: realistic event funnel, no secondary view of the own test page, crawler machine events present', () => {
  const awardsEvents = TRAFFIC.Events.filter((e) => e.SplitTestID === AWARDS.ID && !e.IsMachineEvent);
  for (const type of ['Page View', 'Split Test Expose', 'Form Start', 'Form Submit', 'Custom']) {
    assert.ok(awardsEvents.some((e) => e.EventType === type), `awards has ${type}`);
  }
  const submitters = new Set(awardsEvents.filter((e) => e.EventType === 'Form Submit').map((e) => e.VisitorID));
  const starters = new Set(awardsEvents.filter((e) => e.EventType === 'Form Start').map((e) => e.VisitorID));
  const abandoners = new Set(awardsEvents.filter((e) => e.EventType === 'Custom' && e.Channel === 'Product').map((e) => e.VisitorID));
  const bouncers = new Set(awardsEvents.filter((e) => e.EventType === 'Custom' && e.Channel === 'Web').map((e) => e.VisitorID));
  for (const v of submitters) assert.ok(starters.has(v) && !abandoners.has(v) && !bouncers.has(v));
  for (const v of abandoners) assert.ok(starters.has(v) && !bouncers.has(v));

  const awardsVisitors = new Set(TRAFFIC.Assignments.filter((a) => a.SplitTestID === AWARDS.ID).map((a) => a.VisitorID));
  const secondary = TRAFFIC.Events.filter((e) => awardsVisitors.has(e.VisitorID) && e.EventType === 'Page View' && e.SplitTestID === null);
  assert.ok(secondary.length > 500);
  assert.ok(secondary.every((e) => e.SourceRecordID !== AWARDS_PAGE_ID && !e.PageURL.endsWith('/awards-2027')));

  const machine = TRAFFIC.Events.filter((e) => e.IsMachineEvent && e.SplitTestID === AWARDS.ID);
  assert.ok(machine.length >= 2, `awards machine events: ${machine.length}`);
  assert.ok(machine.every((e) => e.EventType === 'Split Test Expose' && e.SourceRecordID === AWARDS_PAGE_ID));

  const named = ICF_WORLD.namedVisitors.filter((n) => n.Test === 'awards');
  assert.equal(named.length, 3);
  for (const n of named) {
    assert.match(n.Email, /@[a-z0-9-]+\.worldcheese-demo\.example$/);
    const visitorID = DeterministicUUID(`visitor:named-${n.Key}`);
    const asg = TRAFFIC.Assignments.find((a) => a.SplitTestID === AWARDS.ID && a.VisitorID === visitorID);
    assert.equal(asg.SplitTestVariantID, AWARDS.Variants.find((v) => v.Key === n.ArmKey).ID);
  }
});

test('goal matching mirrors MJ (EventType + Channel only); Custom events carry their EventName and goals differ by Channel', () => {
  const bounce = AWARDS.Goals.find((g) => g.CustomEventName === 'bounce');
  const abandon = AWARDS.Goals.find((g) => g.CustomEventName === 'form-abandonment');
  const evt = (channel, name) => ({ EventType: 'Custom', Channel: channel, Properties: name ? JSON.stringify({ EventName: name }) : null });
  // MJ's matchesEngagementGoalConfig never reads Properties.EventName — neither may we.
  assert.equal(EventMatchesICFGoal(evt('Web', 'bounce'), bounce), true);
  assert.equal(EventMatchesICFGoal(evt('Web', 'something-else'), bounce), true);
  assert.equal(EventMatchesICFGoal(evt('Web', null), bounce), true);
  assert.equal(EventMatchesICFGoal(evt('Product', 'bounce'), bounce), false);
  assert.equal(EventMatchesICFGoal(evt('Product', 'form-abandonment'), abandon), true);
  assert.equal(EventMatchesICFGoal({ EventType: 'Form Submit', Channel: 'Web' }, bounce), false);
  const primary = AWARDS.Goals.find((g) => g.Role === 'Primary');
  assert.equal(EventMatchesICFGoal({ EventType: 'Form Submit', Channel: 'Web', Properties: null }, primary), true);
  assert.equal(EventMatchesICFGoal({ EventType: 'Form Submit', Channel: 'Product', Properties: null }, primary), false);

  for (const testCfg of Object.values(ICF_WORLD.tests)) {
    const custom = testCfg.Goals.filter((g) => g.EventType === 'Custom');
    // Because matching ignores EventName, two Custom goals sharing a Channel would cross-count.
    assert.equal(new Set(custom.map((g) => g.Channel)).size, custom.length, `${testCfg.Slug}: Custom goals have distinct Channels`);
    const customEvents = TRAFFIC.Events.filter((e) => e.SplitTestID === testCfg.ID && e.EventType === 'Custom');
    assert.ok(customEvents.length > 0, `${testCfg.Slug}: has Custom events`);
    for (const e of customEvents) {
      const goal = custom.find((g) => g.Channel === e.Channel);
      assert.ok(goal, `${testCfg.Slug}: Custom event on Channel ${e.Channel} maps to a goal`);
      assert.equal(props(e).EventName, goal.CustomEventName, `${testCfg.Slug} ${e.ID}: Properties.EventName`);
    }
    for (const g of custom) {
      assert.ok(customEvents.some((e) => props(e).EventName === g.CustomEventName), `${testCfg.Slug}: some event is named ${g.CustomEventName}`);
    }
  }
});

test('CountICFGoalOutcomes enforces MJ attribution: own exposed arm, after exposure, within the window', () => {
  const B = AWARDS.Variants.find((v) => v.Key === 'B').ID;
  const C = AWARDS.Variants.find((v) => v.Key === 'C').ID;
  const exposedAt = Date.UTC(2026, 11, 1, 12, 0, 0);
  const windowMs = AWARDS.AttributionWindowHours * 3_600_000;
  const cases = [
    // [label, arm, exposed?, event SplitTestVariantID, offset from exposure (ms), counts?]
    ['at exposure (boundary)', B, true, B, 0, true],
    ['inside window', B, true, B, 30 * 60_000, true],
    ['at window end (boundary)', B, true, B, windowMs, true],
    ['event stamped without a variant', B, true, null, 60_000, true],
    ['before exposure', B, true, B, -1, false],
    ['after window', B, true, B, windowMs + 1, false],
    ['event variant mismatches assignment', B, true, C, 60_000, false],
    ['never exposed', B, false, B, 60_000, false],
  ];
  const traffic = { Assignments: [], Events: [] };
  cases.forEach(([label, arm, exposed, evtVariant, offset], i) => {
    const visitorID = DeterministicUUID(`spec-visitor:${i}`);
    traffic.Assignments.push({ ID: `a${i}`, SplitTestID: AWARDS.ID, SplitTestVariantID: arm, VisitorID: visitorID, FirstExposedAt: exposed ? new Date(exposedAt) : null });
    traffic.Events.push({ ID: `e${i}`, VisitorID: visitorID, SplitTestID: AWARDS.ID, SplitTestVariantID: evtVariant, EventType: 'Form Submit', Channel: 'Web', IsMachineEvent: false, OccurredAt: new Date(exposedAt + offset), Label: label });
  });
  // A machine event and an unstamped event never count, even for an exposed B visitor.
  traffic.Events.push({ ...traffic.Events[1], ID: 'machine', IsMachineEvent: true });
  traffic.Events.push({ ...traffic.Events[1], ID: 'unstamped', SplitTestID: null });

  cases.forEach(([label, arm, , , , counts], i) => {
    const assignment = traffic.Assignments[i].FirstExposedAt ? traffic.Assignments[i] : undefined;
    assert.equal(IsAttributableICFEvent(traffic.Events[i], assignment, arm, AWARDS.AttributionWindowHours), counts, label);
  });
  // The C arm cannot claim a B visitor's event, even when the event is stamped C.
  assert.equal(IsAttributableICFEvent(traffic.Events[6], traffic.Assignments[6], C, AWARDS.AttributionWindowHours), false);

  const primary = AWARDS.Goals.find((g) => g.Role === 'Primary');
  const arms = Object.fromEntries(CountICFGoalOutcomes(traffic)[AWARDS.Slug][primary.Name].map((a) => [a.Key, a]));
  assert.equal(arms.B.Conversions, cases.filter((c) => c[5]).length, 'only the attributable B events convert');
  assert.equal(arms.B.Exposed, cases.filter((c) => c[2]).length);
  assert.equal(arms.B.Assigned, cases.length);
  assert.equal(arms.C.Conversions, 0, 'a mismatched-variant event never converts on the other arm');

  // Sanity on the real world: every goal event the seed emits is attributable (nothing silently dropped).
  for (const testCfg of Object.values(ICF_WORLD.tests)) {
    const byVisitor = new Map(TRAFFIC.Assignments.filter((a) => a.SplitTestID === testCfg.ID).map((a) => [a.VisitorID, a]));
    for (const goal of testCfg.Goals) {
      for (const e of TRAFFIC.Events.filter((x) => x.SplitTestID === testCfg.ID && !x.IsMachineEvent && EventMatchesICFGoal(x, goal))) {
        assert.ok(IsAttributableICFEvent(e, byVisitor.get(e.VisitorID), e.SplitTestVariantID, testCfg.AttributionWindowHours), `${testCfg.Slug} ${goal.Name} ${e.ID}`);
      }
    }
  }
});

test('every treatment arm of all 3 tests has a published VariantOverride that differs from control', () => {
  for (const testCfg of Object.values(ICF_WORLD.tests)) {
    const { fields, spec } = publishedVersionFor(testCfg);
    const blocks = new Map(spec.Blocks.map((b) => [b.ID, b]));
    const control = testCfg.Variants.find((v) => v.IsControl);
    assert.equal(spec.VariantOverrides?.[control.Key], undefined, `${testCfg.Slug}: control ${control.Key} renders the base spec`);
    const treatments = testCfg.Variants.filter((v) => !v.IsControl);
    assert.deepEqual(Object.keys(spec.VariantOverrides ?? {}).sort(), treatments.map((v) => v.Key).sort(), `${testCfg.Slug}: one override per treatment`);
    const rendered = new Set();
    for (const v of treatments) {
      const o = spec.VariantOverrides[v.Key];
      assert.ok(o.Title && o.Title !== fields.Title, `${testCfg.Slug} ${v.Key}: Title differs from control`);
      const changed = [];
      for (const [blockID, overrides] of Object.entries(o.BlockPropOverrides ?? {})) {
        assert.ok(blocks.has(blockID), `${testCfg.Slug} ${v.Key}: block '${blockID}' exists on the control layout`);
        for (const [prop, value] of Object.entries(overrides)) {
          assert.equal(typeof value, 'string', `${testCfg.Slug} ${v.Key}: ${blockID}.${prop} is copy`);
          if (blocks.get(blockID).Props[prop] !== value) changed.push(`${blockID}.${prop}`);
        }
      }
      assert.ok(changed.length > 0, `${testCfg.Slug} ${v.Key}: overrides at least one block prop to a new value`);
      rendered.add(JSON.stringify(o.BlockPropOverrides));
    }
    assert.equal(rendered.size, treatments.length, `${testCfg.Slug}: every treatment renders distinct copy`);
  }

  // Awards: each treatment's hero CTA is its own variant story; the control is the standard form.
  const { fields, spec } = publishedVersionFor(AWARDS);
  for (const v of AWARDS.Variants.filter((x) => !x.IsControl)) {
    const o = spec.VariantOverrides[v.Key];
    assert.equal(o.BlockPropOverrides.hero.CtaLabel, v.Name, `awards ${v.Key}: hero CTA is "${v.Name}"`);
    assert.ok(o.Title.includes(v.Name), `awards ${v.Key}: Title names the path`);
    assert.ok(o.BlockPropOverrides.entry?.Headline, `awards ${v.Key}: entry form headline reframed`);
    assert.equal(o.BlockPropOverrides.entry.Config, undefined, `awards ${v.Key}: form fields stay identical across arms`);
  }
  const controlName = AWARDS.Variants.find((v) => v.IsControl).Name;
  assert.equal(controlName, 'Enter Your Wheel — Standard Form');
  assert.match(fields.Title, /Enter Your Wheel/);
  assert.equal(spec.Blocks.find((b) => b.ID === 'nav').Props.CtaLabel, 'Enter Your Wheel');
});

test('awards FormKey and abandonment fields match the published form; every page publishes before its test starts', () => {
  const { spec } = publishedVersionFor(AWARDS);
  const entry = spec.Blocks.find((b) => b.ID === 'entry');
  assert.equal(entry.Type, 'form-embed');
  assert.equal(AWARDS.FormKey, entry.Props.FormKey);
  assert.equal(AWARDS.FormKey, 'pk_icf_awards_2027_entry');
  assert.deepEqual(AWARDS.FormFields, entry.Props.Config.Fields.map((f) => f.Name));

  const formEvents = TRAFFIC.Events.filter((e) => e.SplitTestID === AWARDS.ID && ['Form Start', 'Form Submit'].includes(e.EventType));
  const abandons = TRAFFIC.Events.filter((e) => e.SplitTestID === AWARDS.ID && e.EventType === 'Custom' && e.Channel === 'Product');
  assert.ok(formEvents.length > 0 && abandons.length > 0);
  for (const e of [...formEvents, ...abandons]) assert.equal(props(e).FormKey, AWARDS.FormKey, `${e.ID}: FormKey`);
  for (const e of abandons) assert.ok(AWARDS.FormFields.includes(props(e).LastField), `${e.ID}: LastField ${props(e).LastField}`);
  assert.equal(new Set(abandons.map((e) => props(e).LastField)).size, AWARDS.FormFields.length, 'abandonment spreads across every field');

  const tests = readConfig('split-tests', '.split-tests.json');
  for (const testCfg of Object.values(ICF_WORLD.tests)) {
    const { fields } = publishedVersionFor(testCfg);
    const startedAt = tests.find((t) => t.primaryKey.ID === testCfg.ID).fields.StartedAt;
    assert.ok(Date.parse(fields.PublishedAt) < Date.parse(startedAt), `${testCfg.Slug}: published ${fields.PublishedAt} before StartedAt ${startedAt}`);
  }
  assert.equal(publishedVersionFor(AWARDS).fields.PublishedAt, '2026-11-20T10:00:00.000Z');
});

test('awards assignments use the canonical v:<visitor-id> SubjectKey; legacy tests keep visitor:<visitor-id>', () => {
  for (const a of TRAFFIC.Assignments) {
    const expected = a.SplitTestID === AWARDS.ID ? `v:${a.VisitorID.toLowerCase()}` : `visitor:${a.VisitorID.toLowerCase()}`;
    assert.equal(a.SubjectKey, expected, a.ID);
  }
  assert.ok(TRAFFIC.Assignments.some((a) => a.SubjectKey.startsWith('v:')));
});

test('awards visitors are settled from emitted events: LastSeenAt, LastTouchAttribution, single exposure', () => {
  let withSecondary = 0;
  let firstTouchOnly = 0;
  for (const v of TRAFFIC.Visitors.filter((x) => AWARDS_VISITOR_IDS.has(x.ID))) {
    const evts = TRAFFIC.Events.filter((e) => e.VisitorID === v.ID);
    const latest = evts.reduce((m, e) => (e.OccurredAt > m ? e.OccurredAt : m), v.FirstSeenAt);
    assert.equal(v.LastSeenAt.getTime(), latest.getTime(), `${v.ID}: LastSeenAt is the latest event`);
    const secondary = evts.find((e) => e.EventType === 'Page View' && e.SplitTestID === null && !e.IsMachineEvent);
    const last = JSON.parse(v.LastTouchAttribution);
    if (secondary) {
      withSecondary++;
      assert.equal(last.PageURL, secondary.PageURL);
      assert.equal(last.CapturedAt, secondary.OccurredAt.toISOString());
    } else {
      firstTouchOnly++;
      assert.equal(v.LastTouchAttribution, v.FirstTouchAttribution, `${v.ID}: no onward page view, last touch = first touch`);
    }
    if (evts.some((e) => e.EventType === 'Custom' && e.Channel === 'Web')) assert.equal(secondary, undefined, 'bouncers have no onward view');
  }
  assert.ok(withSecondary > 500 && firstTouchOnly > 1000, `${withSecondary} / ${firstTouchOnly}`);
  for (const a of TRAFFIC.Assignments.filter((x) => x.SplitTestID === AWARDS.ID)) {
    const exposes = TRAFFIC.Events.filter((e) => e.VisitorID === a.VisitorID && e.EventType === 'Split Test Expose' && !e.IsMachineEvent).length;
    assert.equal(a.ExposureCount, exposes, `${a.ID}: ExposureCount equals emitted exposures`);
    assert.equal(a.LastExposedAt?.getTime() ?? null, a.FirstExposedAt?.getTime() ?? null);
  }
});

test('legacy congress & renewal rows are byte-identical to the pre-6-arm seed (golden counts + fingerprint)', () => {
  const visitors = TRAFFIC.Visitors.filter((v) => !AWARDS_VISITOR_IDS.has(v.ID));
  const assignments = TRAFFIC.Assignments.filter((a) => a.SplitTestID !== AWARDS.ID);
  const events = TRAFFIC.Events.filter((e) => !AWARDS_VISITOR_IDS.has(e.VisitorID));
  assert.equal(visitors.length, 2942, 'legacy visitors');
  assert.equal(assignments.length, 2912, 'legacy assignments');
  assert.equal(events.length, 8281, 'legacy events');
  const sha = (rows) => createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  // Fingerprints of the rows already written to seeded databases. If one changes, a re-run
  // would rewrite (or, for assignments, collide with) existing congress/renewal rows.
  assert.deepEqual(
    { visitors: sha(visitors), assignments: sha(assignments), events: sha(events) },
    LEGACY_FINGERPRINT,
  );
});

test('GuardrailStatus matches MJ EvaluateGuardrailBreaches (direction-aware, 100-exposure floor)', () => {
  const min = { Direction: 'Minimize', Threshold: 0.6 };
  const max = { Direction: 'Maximize', Threshold: 0.2 };
  assert.equal(GuardrailStatus(min, 500, 0.59), 'healthy');
  assert.equal(GuardrailStatus(min, 500, 0.6), 'healthy', 'at threshold is not a breach');
  assert.equal(GuardrailStatus(min, 500, 0.61), 'BREACH');
  assert.equal(GuardrailStatus(max, 500, 0.21), 'healthy');
  assert.equal(GuardrailStatus(max, 500, 0.2), 'healthy');
  assert.equal(GuardrailStatus(max, 500, 0.19), 'BREACH');
  assert.match(GuardrailStatus(min, 99, 0.99), /^insufficient data/);
  assert.equal(GuardrailStatus(min, 100, 0.99), 'BREACH');
  for (const testCfg of Object.values(ICF_WORLD.tests)) {
    for (const goal of testCfg.Goals.filter((g) => g.Role === 'Guardrail')) {
      for (const arm of OUTCOMES[testCfg.Slug][goal.Name]) {
        assert.equal(GuardrailStatus(goal, arm.Exposed, arm.Conversions / arm.Exposed), 'healthy', `${testCfg.Slug} ${goal.Name} ${arm.Key}`);
      }
    }
  }
});

test('preflight lists every missing split test, variant, and goal ID', () => {
  const required = RequiredICFConfigIDs();
  assert.equal(required.SplitTest.length, 3);
  assert.equal(required.SplitTestVariant.length, 10);
  assert.equal(required.SplitTestGoal.length, 8);
  const all = Object.fromEntries(Object.entries(required).map(([t, rows]) => [t, rows.map((r) => r.ID.toLowerCase())]));
  assert.deepEqual(FindMissingICFConfigIDs(all), [], 'case-insensitive match, nothing missing');
  const withoutF = { ...all, SplitTestVariant: all.SplitTestVariant.filter((id) => id !== AWARDS.Variants.find((v) => v.Key === 'F').ID.toLowerCase()) };
  assert.deepEqual(FindMissingICFConfigIDs(withoutF), [`SplitTestVariant ${AWARDS.Slug} F (${AWARDS.Variants.find((v) => v.Key === 'F').ID})`]);
  assert.equal(FindMissingICFConfigIDs({}).length, 21, 'an empty database reports all 21');
});


test('snapshot rows cover every test × goal × arm (18 for awards) with unique deterministic IDs', () => {
  const rows = BuildICFSnapshotRows(OUTCOMES, NOW);
  assert.deepEqual(rows, BuildICFSnapshotRows(OUTCOMES, NOW));
  const expected = Object.values(ICF_WORLD.tests).reduce((sum, t) => sum + t.Goals.length * t.Variants.length, 0);
  assert.equal(rows.length, expected);
  assert.equal(new Set(rows.map((r) => r.ID)).size, rows.length);
  const awardsRows = rows.filter((r) => r.SplitTestID === AWARDS.ID);
  assert.equal(awardsRows.length, 18);
  assert.equal(new Set(awardsRows.map((r) => `${r.SplitTestGoalID}:${r.SplitTestVariantID}`)).size, 18);
  const primaryID = AWARDS.Goals.find((g) => g.Role === 'Primary').ID;
  const best = awardsRows.filter((r) => r.SplitTestGoalID === primaryID).reduce((x, y) => (y.BayesianProbBeatBest > x.BayesianProbBeatBest ? y : x));
  assert.equal(best.SplitTestVariantID, AWARDS.Variants.find((v) => v.Key === 'B').ID);
  assert.ok(best.BayesianProbBeatBest > 0.95);

  // The persisted rows themselves, field by field.
  for (const testCfg of Object.values(ICF_WORLD.tests)) {
    const controlID = testCfg.Variants.find((v) => v.IsControl).ID;
    for (const goal of testCfg.Goals) {
      const goalRows = rows.filter((r) => r.SplitTestGoalID === goal.ID);
      assert.equal(goalRows.length, testCfg.Variants.length);
      const pBestSum = goalRows.reduce((sum, r) => sum + r.BayesianProbBeatBest, 0);
      assert.ok(Math.abs(pBestSum - 1) < 1e-3, `${testCfg.Slug} ${goal.Name}: P(best) sums to 1 (${pBestSum})`);
      for (const r of goalRows) {
        const tag = `${testCfg.Slug} ${goal.Name} ${r.SplitTestVariantID}`;
        assert.equal(r.SplitTestID, testCfg.ID);
        assert.ok(r.ConversionsCount <= r.ExposedCount && r.ExposedCount <= r.AssignedCount, `${tag}: counts nest`);
        assert.equal(r.ConversionRate, Math.round((r.ConversionsCount / r.ExposedCount) * 1e6) / 1e6, `${tag}: rate`);
        assert.ok(r.CredibleIntervalLow >= 0 && r.CredibleIntervalLow < r.CredibleIntervalHigh && r.CredibleIntervalHigh <= 1, `${tag}: CI ordered in [0,1]`);
        if (r.ConversionsCount > 0 && r.ConversionsCount < r.ExposedCount) {
          assert.ok(r.CredibleIntervalLow <= r.ConversionRate && r.ConversionRate <= r.CredibleIntervalHigh, `${tag}: CI brackets rate`);
        } else if (r.ConversionsCount === 0) {
          // Equal-tailed 95% interval of Beta(1, 1 + n) — MJ's StatisticsEngine computes the same
          // thing — sits just above a 0% point estimate (e.g. congress A 'Checkout errors', 0 of 523).
          assert.equal(r.ConversionRate, 0, `${tag}: zero rate`);
          assert.ok(r.CredibleIntervalLow < 0.001 && r.CredibleIntervalHigh < 0.05, `${tag}: zero-conversion CI hugs 0`);
        }
        assert.ok(r.BayesianProbBeatBest >= 0 && r.BayesianProbBeatBest <= 1);
        if (r.SplitTestVariantID === controlID) {
          assert.equal(r.FrequentistPValue, null, `${tag}: control has no p-value`);
        } else {
          assert.ok(typeof r.FrequentistPValue === 'number' && r.FrequentistPValue >= 0 && r.FrequentistPValue <= 1, `${tag}: p-value in [0,1]`);
        }
        assert.equal(r.SnapshotAt.getTime(), NOW);
      }
    }
  }
});

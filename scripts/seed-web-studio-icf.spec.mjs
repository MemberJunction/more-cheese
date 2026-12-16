#!/usr/bin/env node
/**
 * Unit tests for `scripts/seed-web-studio-icf.mjs` (pure world generation — no DB required).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BuildICFTraffic,
  ComputeArmStatistics,
  CountICFGoalOutcomes,
  DeterministicUUID,
  ICF_DOMAIN,
  ICF_WORLD,
} from './seed-web-studio-icf.mjs';

const NOW = Date.UTC(2026, 11, 16, 18, 0, 0);
const REFS = {
  pagesEntityID: '11111111-1111-4111-8111-111111111111',
  usersEntityID: '22222222-2222-4222-8222-222222222222',
  userIdsByEmail: {
    'm.ashdown@morecheese.example': 'C5045DB1-5FA7-5B3F-820E-2F9A9355643B',
  },
};

test('DeterministicUUID produces stable uppercase v5-shaped UUIDs', () => {
  const a = DeterministicUUID('brand:icf');
  const b = DeterministicUUID('brand:icf');
  assert.equal(a, b);
  assert.match(a, /^[0-9A-F]{8}-[0-9A-F]{4}-5[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/);
});

test('BuildICFTraffic is deterministic and free of personal PII domains', () => {
  const t1 = BuildICFTraffic(NOW, REFS);
  const t2 = BuildICFTraffic(NOW, REFS);
  assert.deepEqual(t1, t2);
  assert.ok(t1.Visitors.length > 1400);
  assert.ok(t1.Assignments.length > 1400);
  assert.ok(t1.Events.length > 3000);
  assert.equal(new Set(t1.Events.map((e) => e.ID)).size, t1.Events.length);
  assert.ok(t1.Events.every((e) => typeof e.ID === 'string' && e.ID.length === 36));

  const serialized = JSON.stringify(t1);
  assert.equal(/b[l]ue\s*-?c[y]press/i.test(serialized), false);
  assert.equal(/\ba[m]ith\b/i.test(serialized), false);
  for (const nv of ICF_WORLD.namedVisitors) {
    assert.match(nv.Email, /@(?:morecheese\.example|(?:[a-z0-9-]+\.)?worldcheese-demo\.example)$/);
  }
  assert.ok(t1.Events.some((e) => e.IsMachineEvent === true));
  assert.ok(t1.Visitors.some((v) => v.TrackingConsentState === 'Denied'));
  assert.ok(t1.Visitors.some((v) => v.TrackingConsentState === 'Unknown'));
});

test('Both running ICF split tests produce P(B beats A) > 0.95 with healthy guardrails', () => {
  const traffic = BuildICFTraffic(NOW, REFS);
  const outcomes = CountICFGoalOutcomes(traffic);

  for (const testCfg of Object.values(ICF_WORLD.tests)) {
    const primaryGoal = testCfg.Goals.find((g) => g.Role === 'Primary');
    const arms = outcomes[testCfg.Slug][primaryGoal.Name];
    const [a, b] = arms;
    assert.ok(b.Conversions / b.Exposed > a.Conversions / a.Exposed, `${testCfg.Slug}: B should beat A`);
    const stats = ComputeArmStatistics(arms, primaryGoal.Direction, ICF_WORLD.rngSeed);
    assert.ok(stats.B.PBest > 0.95, `${testCfg.Slug}: P(B best) = ${stats.B.PBest}`);

    for (const guard of testCfg.Goals.filter((g) => g.Role === 'Guardrail')) {
      for (const arm of outcomes[testCfg.Slug][guard.Name]) {
        assert.ok(arm.Conversions / arm.Exposed < guard.Threshold, `${testCfg.Slug} ${guard.Name} ${arm.Key} within threshold`);
      }
    }
  }
});

#!/usr/bin/env node
/**
 * seed-web-studio-icf.mjs — Idempotent, deterministic high-volume traffic seed for the
 * International Cheese Federation (ICF) Web Studio showcase in `more-cheese`.
 *
 * Declarative ICF Web Studio records (Brand, Brand Kit, Brand Kit Versions, SVG Assets,
 * Page Domain, 7 ICF Pages, Page Versions, 2 Running Split Tests, Variants, and Goals)
 * live under `config/` and are pushed first with `mj sync push`.
 *
 * This script populates the high-volume, time-relative operational tables against the
 * database using parameterized SQL `MERGE` upserts (including `MJ: Engagement Events`,
 * which has `AllowCreateAPI = false`):
 *   - ~1,480 synthetic ICF Visitors (named ICF personas + anonymous + unconsented + crawlers)
 *   - ~1,440 Split Test Assignments across the 2 running ICF Thompson Sampling tests
 *   - ~3,600+ Engagement Events spanning 28 days across all published ICF pages
 *   - Split Test Snapshots computed with 10,000-draw Beta-Binomial posteriors
 *
 * Strictly additive: deterministic UUIDs scoped to `more-cheese-icf-web-studio:*`, and
 * stale-event pruning scopes strictly to `PageURL LIKE 'https://icf.worldcheese-demo.example/%'`.
 * Never touches `MoreCheese` dashboards or any other tenant/world data.
 *
 * Usage:
 *   node scripts/seed-web-studio-icf.mjs --mj ../MJ
 *   node scripts/seed-web-studio-icf.mjs --mj ../MJ --dry-run
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const MAX_PARAMS_PER_STATEMENT = 2000;
const SNAPSHOT_MONTE_CARLO_SAMPLES = 10_000;

export const ICF_DOMAIN = 'icf.worldcheese-demo.example';

/** Deterministic uppercase v5-shaped UUID matching `config/` records. */
export function DeterministicUUID(name) {
  const h = createHash('sha1').update(`more-cheese-icf-web-studio:${name}`).digest('hex');
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`.toUpperCase();
}

function visitorKeyHash(name) {
  return createHash('sha256').update(`more-cheese-icf-visitor:${name}`).digest('hex');
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const raw = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return raw <= 0 ? 1e-12 : raw >= 1 ? 1 - 1e-12 : raw;
  };
}

const id = (name) => DeterministicUUID(name);

export const ICF_WORLD = Object.freeze({
  domain: ICF_DOMAIN,
  brandID: id('brand:icf'),
  brandKitID: id('brand-kit:icf-heritage'),
  pageDomainID: id('page-domain:icf'),
  pages: {
    congress: { ID: id('page:congress-2027'), Slug: 'congress-2027' },
    certification: { ID: id('page:certification'), Slug: 'certification' },
    renew: { ID: id('page:renew-2027'), Slug: 'renew-2027' },
    awards: { ID: id('page:awards-2027'), Slug: 'awards-2027' },
    producers: { ID: id('page:producers'), Slug: 'producers' },
    masterclasses: { ID: id('page:masterclasses'), Slug: 'masterclasses' },
  },
  tests: {
    congress: {
      ID: id('split-test:congress-2027-hero'),
      Slug: 'icf-congress-2027-hero-cta',
      StartedDaysAgo: 28,
      PageKey: 'congress',
      Variants: [
        { ID: id('split-test-variant:congress:A'), Key: 'A', IsControl: true, TrafficShare: 0.35, ConversionRate: 0.092 },
        { ID: id('split-test-variant:congress:B'), Key: 'B', IsControl: false, TrafficShare: 0.65, ConversionRate: 0.156 },
      ],
      Goals: [
        { ID: id('split-test-goal:congress:form-submit'), Name: 'Form Submit', Role: 'Primary', Direction: 'Maximize', EventType: 'Form Submit', Channel: 'Web', Threshold: null },
        { ID: id('split-test-goal:congress:bounce'), Name: 'Bounce rate', Role: 'Guardrail', Direction: 'Minimize', EventType: 'Custom', Channel: 'Web', Threshold: 0.65 },
        { ID: id('split-test-goal:congress:checkout-error'), Name: 'Checkout errors', Role: 'Guardrail', Direction: 'Minimize', EventType: 'Custom', Channel: 'Product', Threshold: 0.02 },
      ],
      TrafficCount: 1650,
    },
    renewal: {
      ID: id('split-test:renewal-2027-framing'),
      Slug: 'icf-renewal-2027-value-framing',
      StartedDaysAgo: 24,
      PageKey: 'renew',
      Variants: [
        { ID: id('split-test-variant:renewal:A'), Key: 'A', IsControl: true, TrafficShare: 0.35, ConversionRate: 0.105 },
        { ID: id('split-test-variant:renewal:B'), Key: 'B', IsControl: false, TrafficShare: 0.65, ConversionRate: 0.195 },
      ],
      Goals: [
        { ID: id('split-test-goal:renewal:checkout-complete'), Name: 'Checkout Complete', Role: 'Primary', Direction: 'Maximize', EventType: 'Checkout Complete', Channel: 'Product', Threshold: null },
        { ID: id('split-test-goal:renewal:bounce'), Name: 'Bounce rate', Role: 'Guardrail', Direction: 'Minimize', EventType: 'Custom', Channel: 'Web', Threshold: 0.65 },
      ],
      TrafficCount: 1250,
    },
  },
  namedVisitors: [
    { Key: 'marguerite', FullName: 'Marguerite Ashdown', Email: 'm.ashdown@morecheese.example', Org: 'International Cheese Federation', IdentityConfidence: 'Verified', ResolutionSource: 'Login', UserLookupEmail: 'm.ashdown@morecheese.example', UTMSource: 'newsletter', UTMMedium: 'email', Test: 'congress' },
    { Key: 'ruben', FullName: 'Ruben Castellanos', Email: 'r.castellanos@morecheese.example', Org: 'International Cheese Federation', IdentityConfidence: 'Verified', ResolutionSource: 'Login', UserLookupEmail: 'r.castellanos@morecheese.example', UTMSource: 'newsletter', UTMMedium: 'email', Test: 'congress' },
    { Key: 'ingrid', FullName: 'Ingrid Halloway', Email: 'i.halloway@morecheese.example', Org: 'International Cheese Federation', IdentityConfidence: 'Verified', ResolutionSource: 'Magic Link', UserLookupEmail: 'i.halloway@morecheese.example', UTMSource: 'linkedin', UTMMedium: 'social', Test: 'renewal' },
    { Key: 'matteo', FullName: 'Matteo Mikkelsen', Email: 'matteo.mikkelsen@alpine-guild.worldcheese-demo.example', Org: 'Alpage du Haut-Jura Cooperative', IdentityConfidence: 'Verified', ResolutionSource: 'Checkout', UserLookupEmail: null, UTMSource: 'partner', UTMMedium: 'referral', Test: 'congress' },
    { Key: 'claire', FullName: 'Claire Beaumont', Email: 'claire.beaumont@loire-affineurs.worldcheese-demo.example', Org: 'Loire Valley Cave Guild', IdentityConfidence: 'Self Asserted', ResolutionSource: 'Form Submit', UserLookupEmail: null, UTMSource: 'newsletter', UTMMedium: 'email', Test: 'congress' },
    { Key: 'henrik', FullName: 'Henrik Lindqvist', Email: 'henrik.lindqvist@nordic-creamery.worldcheese-demo.example', Org: 'Nordic Farmhouse Dairy Collective', IdentityConfidence: 'Verified', ResolutionSource: 'Checkout', UserLookupEmail: null, UTMSource: 'search', UTMMedium: 'cpc', Test: 'renewal' },
    { Key: 'sofia', FullName: 'Sofia Marchetti', Email: 'sofia.marchetti@valtaleggio.worldcheese-demo.example', Org: 'Caseificio Val Taleggio', IdentityConfidence: 'Self Asserted', ResolutionSource: 'Form Submit', UserLookupEmail: null, UTMSource: 'partner', UTMMedium: 'referral', Test: 'congress' },
    { Key: 'kenji', FullName: 'Kenji Takahashi', Email: 'kenji.takahashi@hokkaido-artisan.worldcheese-demo.example', Org: 'Hokkaido Meadow Creamery', IdentityConfidence: 'Enrichment Inferred', ResolutionSource: 'Enrichment Webhook', UserLookupEmail: null, UTMSource: 'linkedin', UTMMedium: 'social', Test: 'renewal' },
  ],
  anonymousShowcaseCount: 6,
  unconsentedVisitors: { Unknown: 20, Denied: 8 },
  rngSeed: 20271014,
});

// ── Beta-Binomial Snapshot Statistics (mirrors server StatisticsEngine) ────────

function sampleGamma(shape, rand) {
  if (shape < 1) return sampleGamma(shape + 1, rand) * Math.pow(rand(), 1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x;
    let v;
    do {
      x = Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rand();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

function erfc(x) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const poly = -1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))));
  const ans = t * Math.exp(-z * z + poly);
  return x >= 0 ? ans : 2 - ans;
}

const round6 = (v) => Math.round(v * 1e6) / 1e6;

export function ComputeArmStatistics(arms, direction, seed) {
  const rand = seededRandom(seed);
  const draws = arms.map((a) => {
    const alpha = 1 + a.Conversions;
    const beta = 1 + Math.max(0, a.Exposed - a.Conversions);
    return Array.from({ length: SNAPSHOT_MONTE_CARLO_SAMPLES }, () => {
      const g1 = sampleGamma(alpha, rand);
      const g2 = sampleGamma(beta, rand);
      return g1 / (g1 + g2);
    });
  });
  const wins = arms.map(() => 0);
  for (let s = 0; s < SNAPSHOT_MONTE_CARLO_SAMPLES; s++) {
    let best = 0;
    for (let i = 1; i < arms.length; i++) {
      if (direction === 'Minimize' ? draws[i][s] < draws[best][s] : draws[i][s] > draws[best][s]) best = i;
    }
    wins[best]++;
  }
  const control = arms.find((a) => a.IsControl) ?? arms[0];
  const result = {};
  arms.forEach((a, i) => {
    const sorted = [...draws[i]].sort((x, y) => x - y);
    const n = sorted.length - 1;
    let pValue = null;
    if (a !== control && a.Exposed > 0 && control.Exposed > 0) {
      const pooled = (a.Conversions + control.Conversions) / (a.Exposed + control.Exposed);
      const variance = pooled * (1 - pooled) * (1 / a.Exposed + 1 / control.Exposed);
      pValue = variance > 0 ? round6(erfc(Math.abs(a.Conversions / a.Exposed - control.Conversions / control.Exposed) / Math.sqrt(variance) / Math.SQRT2)) : 1;
    }
    result[a.Key] = {
      Rate: a.Exposed > 0 ? round6(a.Conversions / a.Exposed) : 0,
      PBest: round6(wins[i] / SNAPSHOT_MONTE_CARLO_SAMPLES),
      PValue: pValue,
      Low: round6(sorted[Math.floor(0.025 * n)]),
      High: round6(sorted[Math.ceil(0.975 * n)]),
    };
  });
  return result;
}

// ── Traffic Builder (pure, deterministic given `now` and entity IDs) ──────────

const UTM_MIX = [
  { UTMSource: 'newsletter', UTMMedium: 'email', ReferrerHost: `digest.${ICF_DOMAIN}`, Weight: 0.40 },
  { UTMSource: 'linkedin', UTMMedium: 'social', ReferrerHost: 'social.example', Weight: 0.25 },
  { UTMSource: 'search', UTMMedium: 'cpc', ReferrerHost: 'search.example', Weight: 0.20 },
  { UTMSource: 'partner', UTMMedium: 'referral', ReferrerHost: `guilds.${ICF_DOMAIN}`, Weight: 0.15 },
];

const SECONDARY_SLUGS = ['certification', 'awards-2027', 'producers', 'masterclasses'];

function pickUtm(r) {
  let acc = 0;
  for (const u of UTM_MIX) {
    acc += u.Weight;
    if (r < acc) return u;
  }
  return UTM_MIX[UTM_MIX.length - 1];
}

export function BuildICFTraffic(now, refs) {
  const rand = seededRandom(ICF_WORLD.rngSeed);
  const visitors = [];
  const assignments = [];
  const events = [];

  const at = (ms) => new Date(Math.min(now - 20_000, ms));

  function addVisitorAndTestActivity(person, testCfg, assignedAt, isShowcase) {
    const visitorID = id(`visitor:${person.Key}`);
    const pageMeta = ICF_WORLD.pages[testCfg.PageKey];
    const utm = person.Named ? (UTM_MIX.find((u) => u.UTMSource === person.Named.UTMSource) ?? UTM_MIX[0]) : pickUtm(rand());
    const armIdx = person.Named ? (person.Named.Key === 'sofia' ? 0 : 1) : (rand() < testCfg.Variants[0].TrafficShare ? 0 : 1);
    const variant = testCfg.Variants[armIdx];

    const pageUrl = `https://${ICF_DOMAIN}/${pageMeta.Slug}`;
    const firstTouch = {
      CapturedAt: new Date(assignedAt).toISOString(),
      PageURL: `${pageUrl}?utm_source=${utm.UTMSource}&utm_medium=${utm.UTMMedium}&utm_campaign=${pageMeta.Slug}`,
      ReferrerHost: utm.ReferrerHost,
      UTMSource: utm.UTMSource,
      UTMMedium: utm.UTMMedium,
      UTMCampaign: pageMeta.Slug,
    };
    const nextSlug = SECONDARY_SLUGS[Math.floor(rand() * SECONDARY_SLUGS.length)];
    const lastTouch = {
      ...firstTouch,
      CapturedAt: at(assignedAt + (isShowcase ? 3 * MINUTE_MS : DAY_MS)).toISOString(),
      PageURL: `https://${ICF_DOMAIN}/${nextSlug}`,
    };

    const linkedUserID = person.Named?.UserLookupEmail ? (refs.userIdsByEmail[person.Named.UserLookupEmail] ?? null) : null;
    visitors.push({
      ID: visitorID,
      VisitorKeyHash: visitorKeyHash(person.Key),
      PrincipalEntityID: linkedUserID ? refs.usersEntityID : null,
      PrincipalRecordID: linkedUserID,
      IdentityConfidence: person.Named ? person.Named.IdentityConfidence : 'Anonymous',
      ResolutionSource: person.Named ? person.Named.ResolutionSource : null,
      ResolvedAt: person.Named ? at(assignedAt + 2 * MINUTE_MS) : null,
      EnrichmentProfile: person.Named
        ? JSON.stringify({
            Provider: 'ICF Guild Directory Enrichment',
            MatchedAt: at(assignedAt + 2 * MINUTE_MS).toISOString(),
            Confidence: 0.96,
            FullName: person.Named.FullName,
            Email: person.Named.Email,
            CompanyName: person.Named.Org,
            CompanyDomain: ICF_DOMAIN,
          })
        : null,
      TrackingConsentState: 'Granted',
      FirstTouchAttribution: JSON.stringify(firstTouch),
      LastTouchAttribution: JSON.stringify(lastTouch),
      Configuration: JSON.stringify({ ConsentCategories: { Analytics: true, Marketing: true }, Locale: 'en-US', Timezone: 'Europe/Zurich' }),
      FirstSeenAt: at(assignedAt),
      LastSeenAt: at(assignedAt + (isShowcase ? 4 * MINUTE_MS : DAY_MS)),
      IsErased: false,
    });

    if (person.Kind === 'crawler') {
      events.push({
        ID: id(`event:${person.Key}:view`),
        VisitorID: visitorID,
        PrincipalEntityID: null,
        PrincipalRecordID: null,
        EventType: 'Page View',
        Channel: 'Web',
        SourceEntityID: refs.pagesEntityID,
        SourceRecordID: pageMeta.ID,
        SplitTestID: null,
        SplitTestVariantID: null,
        CampaignCode: pageMeta.Slug,
        UTMSource: null,
        UTMMedium: null,
        UTMCampaign: null,
        ReferrerHost: null,
        PageURL: pageUrl,
        SessionID: `icf-bot-${person.Key}`,
        IsMachineEvent: true,
        Properties: JSON.stringify({ UserAgentClass: 'crawler', Crawler: 'icf-index-bot' }),
        OccurredAt: at(assignedAt),
      });
      events.push({
        ID: id(`event:${person.Key}:expose`),
        VisitorID: visitorID,
        PrincipalEntityID: null,
        PrincipalRecordID: null,
        EventType: 'Split Test Expose',
        Channel: 'Web',
        SourceEntityID: refs.pagesEntityID,
        SourceRecordID: pageMeta.ID,
        SplitTestID: testCfg.ID,
        SplitTestVariantID: variant.ID,
        CampaignCode: pageMeta.Slug,
        UTMSource: null,
        UTMMedium: null,
        UTMCampaign: null,
        ReferrerHost: null,
        PageURL: pageUrl,
        SessionID: `icf-bot-${person.Key}`,
        IsMachineEvent: true,
        Properties: JSON.stringify({ UserAgentClass: 'crawler' }),
        OccurredAt: at(assignedAt + 2000),
      });
      return;
    }

    const exposed = person.Named || isShowcase ? true : rand() < 0.94;
    const firstExposedAt = exposed ? assignedAt + (2 + rand() * 18) * 1000 : null;
    assignments.push({
      ID: id(`assignment:${testCfg.Slug}:${person.Key}`),
      SplitTestID: testCfg.ID,
      SplitTestVariantID: variant.ID,
      SubjectKind: 'Visitor',
      VisitorID: visitorID,
      SubjectKey: `visitor:${visitorID.toLowerCase()}`,
      AssignmentSource: 'Bandit',
      AssignedAt: at(assignedAt),
      FirstExposedAt: firstExposedAt ? at(firstExposedAt) : null,
      LastExposedAt: firstExposedAt ? at(firstExposedAt) : null,
      ExposureCount: exposed ? 1 + Math.floor(rand() * 3) : 0,
    });

    const baseEvt = {
      VisitorID: visitorID,
      PrincipalEntityID: linkedUserID ? refs.usersEntityID : null,
      PrincipalRecordID: linkedUserID,
      SourceEntityID: refs.pagesEntityID,
      SourceRecordID: pageMeta.ID,
      SplitTestID: testCfg.ID,
      SplitTestVariantID: variant.ID,
      CampaignCode: pageMeta.Slug,
      UTMSource: utm.UTMSource,
      UTMMedium: utm.UTMMedium,
      UTMCampaign: pageMeta.Slug,
      ReferrerHost: utm.ReferrerHost,
      PageURL: pageUrl,
      SessionID: `icf-sess-${person.Key}`,
      IsMachineEvent: false,
    };

    events.push({ ...baseEvt, ID: id(`event:${person.Key}:view`), EventType: 'Page View', Channel: 'Web', Properties: null, OccurredAt: at(assignedAt) });
    if (!firstExposedAt) return;
    events.push({ ...baseEvt, ID: id(`event:${person.Key}:expose`), EventType: 'Split Test Expose', Channel: 'Web', Properties: null, OccurredAt: at(firstExposedAt) });

    const pace = isShowcase ? 0.08 : 1;
    const converts = person.Named ? person.Named.Key !== 'sofia' : rand() < variant.ConversionRate;

    if (testCfg === ICF_WORLD.tests.congress) {
      if (converts) {
        const submitAt = firstExposedAt + (3 + rand() * 35) * pace * MINUTE_MS;
        events.push({ ...baseEvt, ID: id(`event:${person.Key}:form-start`), EventType: 'Form Start', Channel: 'Web', Properties: null, OccurredAt: at(submitAt - 2 * pace * MINUTE_MS) });
        events.push({ ...baseEvt, ID: id(`event:${person.Key}:form-submit`), EventType: 'Form Submit', Channel: 'Web', Properties: JSON.stringify({ FormKey: 'pk_icf_congress_2027_registration' }), OccurredAt: at(submitAt) });
        if (rand() < 0.38 || person.Named?.Key === 'matteo') {
          events.push({ ...baseEvt, ID: id(`event:${person.Key}:checkout-start`), EventType: 'Checkout Start', Channel: 'Product', Properties: null, OccurredAt: at(submitAt + 3 * pace * MINUTE_MS) });
          if (rand() < 0.025) {
            events.push({ ...baseEvt, ID: id(`event:${person.Key}:checkout-err`), EventType: 'Custom', Channel: 'Product', Properties: JSON.stringify({ EventName: 'checkout-error', Code: 'card_declined' }), OccurredAt: at(submitAt + 4 * pace * MINUTE_MS) });
          } else {
            events.push({ ...baseEvt, ID: id(`event:${person.Key}:checkout-done`), EventType: 'Checkout Complete', Channel: 'Product', Properties: JSON.stringify({ Item: 'Early-Bird Congress Pass' }), OccurredAt: at(submitAt + 5 * pace * MINUTE_MS) });
          }
        }
      } else if (rand() < 0.34) {
        events.push({ ...baseEvt, ID: id(`event:${person.Key}:bounce`), EventType: 'Custom', Channel: 'Web', Properties: JSON.stringify({ EventName: 'bounce', DwellSeconds: Math.round(4 + rand() * 8) }), OccurredAt: at(firstExposedAt + 8000) });
      }
    } else {
      if (converts) {
        const coAt = firstExposedAt + (4 + rand() * 25) * pace * MINUTE_MS;
        events.push({ ...baseEvt, ID: id(`event:${person.Key}:checkout-start`), EventType: 'Checkout Start', Channel: 'Product', Properties: null, OccurredAt: at(coAt - 2 * pace * MINUTE_MS) });
        events.push({ ...baseEvt, ID: id(`event:${person.Key}:checkout-done`), EventType: 'Checkout Complete', Channel: 'Product', Properties: JSON.stringify({ Plan: '2027 Master Guild Renewal' }), OccurredAt: at(coAt) });
      } else if (rand() < 0.31) {
        events.push({ ...baseEvt, ID: id(`event:${person.Key}:bounce`), EventType: 'Custom', Channel: 'Web', Properties: JSON.stringify({ EventName: 'bounce', DwellSeconds: Math.round(4 + rand() * 7) }), OccurredAt: at(firstExposedAt + 7500) });
      }
    }

    if (isShowcase || rand() < 0.32) {
      const targetKey = nextSlug === 'certification' ? 'certification' : nextSlug === 'awards-2027' ? 'awards' : nextSlug === 'producers' ? 'producers' : 'masterclasses';
      const secPage = ICF_WORLD.pages[targetKey];
      events.push({
        ID: id(`event:${person.Key}:secondary:${secPage.Slug}`),
        VisitorID: visitorID,
        PrincipalEntityID: linkedUserID ? refs.usersEntityID : null,
        PrincipalRecordID: linkedUserID,
        EventType: 'Page View',
        Channel: 'Web',
        SourceEntityID: refs.pagesEntityID,
        SourceRecordID: secPage.ID,
        SplitTestID: null,
        SplitTestVariantID: null,
        CampaignCode: secPage.Slug,
        UTMSource: utm.UTMSource,
        UTMMedium: utm.UTMMedium,
        UTMCampaign: secPage.Slug,
        ReferrerHost: ICF_DOMAIN,
        PageURL: `https://${ICF_DOMAIN}/${secPage.Slug}`,
        SessionID: `icf-sess-${person.Key}`,
        IsMachineEvent: false,
        Properties: null,
        OccurredAt: at(firstExposedAt + (5 + rand() * 40) * pace * MINUTE_MS),
      });
    }
  }

  // Multi-day synthetic traffic for both running tests (even daily spread; stops 3h ago so showcase rows stay newest)
  for (const [testKey, testCfg] of Object.entries(ICF_WORLD.tests)) {
    const startMs = now - testCfg.StartedDaysAgo * DAY_MS;
    const spanMs = now - startMs - 3 * 60 * MINUTE_MS;
    for (let i = 0; i < testCfg.TrafficCount; i++) {
      const assignedAt = startMs + ((i + rand()) / testCfg.TrafficCount) * spanMs;
      addVisitorAndTestActivity({ Key: `${testKey}-traffic-${i}`, Kind: 'traffic' }, testCfg, assignedAt, false);
    }
  }

  // Recent anonymous showcase + crawler rows
  for (let i = 0; i < ICF_WORLD.anonymousShowcaseCount; i++) {
    const kind = i >= ICF_WORLD.anonymousShowcaseCount - 2 ? 'crawler' : 'showcase';
    const assignedAt = now - (14 + (ICF_WORLD.anonymousShowcaseCount - i) * 7) * MINUTE_MS;
    const testCfg = i % 2 === 0 ? ICF_WORLD.tests.congress : ICF_WORLD.tests.renewal;
    addVisitorAndTestActivity({ Key: `anon-icf-${i + 1}`, Kind: kind }, testCfg, assignedAt, true);
  }

  // Most recent: Named ICF showcase visitors (newest first in Visitors stream)
  ICF_WORLD.namedVisitors.forEach((named, idx) => {
    const assignedAt = now - (ICF_WORLD.namedVisitors.length - idx) * 4 * MINUTE_MS;
    const testCfg = named.Test === 'renewal' ? ICF_WORLD.tests.renewal : ICF_WORLD.tests.congress;
    addVisitorAndTestActivity({ Key: `named-${named.Key}`, Kind: 'named', Named: named }, testCfg, assignedAt, true);
  });

  // Unconsented visitors
  for (const [state, count] of Object.entries(ICF_WORLD.unconsentedVisitors)) {
    for (let i = 0; i < count; i++) {
      const key = `icf-unconsented-${state.toLowerCase()}-${i}`;
      const seen = new Date(now - (1 + i) * 0.85 * DAY_MS);
      visitors.push({
        ID: id(`visitor:${key}`),
        VisitorKeyHash: visitorKeyHash(key),
        PrincipalEntityID: null,
        PrincipalRecordID: null,
        IdentityConfidence: 'Anonymous',
        ResolutionSource: null,
        ResolvedAt: null,
        EnrichmentProfile: null,
        TrackingConsentState: state,
        FirstTouchAttribution: null,
        LastTouchAttribution: null,
        Configuration: null,
        FirstSeenAt: seen,
        LastSeenAt: seen,
        IsErased: false,
      });
    }
  }

  return { Visitors: visitors, Assignments: assignments, Events: events };
}

export function CountICFGoalOutcomes(traffic) {
  const exposedByVisitor = new Map();
  for (const a of traffic.Assignments) {
    if (a.FirstExposedAt) exposedByVisitor.set(`${a.SplitTestID}:${a.VisitorID}`, a);
  }
  const outcomes = {};
  for (const testCfg of Object.values(ICF_WORLD.tests)) {
    outcomes[testCfg.Slug] = {};
    for (const goal of testCfg.Goals) {
      outcomes[testCfg.Slug][goal.Name] = testCfg.Variants.map((v) => {
        const assigned = traffic.Assignments.filter((a) => a.SplitTestID === testCfg.ID && a.SplitTestVariantID === v.ID);
        const exposed = assigned.filter((a) => a.FirstExposedAt);
        const converted = new Set(
          traffic.Events.filter(
            (e) =>
              !e.IsMachineEvent &&
              e.SplitTestID === testCfg.ID &&
              e.SplitTestVariantID === v.ID &&
              e.EventType === goal.EventType &&
              e.Channel === goal.Channel &&
              exposedByVisitor.has(`${testCfg.ID}:${e.VisitorID}`),
          ).map((e) => e.VisitorID),
        );
        return { Key: v.Key, IsControl: v.IsControl, VariantID: v.ID, Assigned: assigned.length, Exposed: exposed.length, Conversions: converted.size };
      });
    }
  }
  return outcomes;
}

// ── Database Connection & SQL MERGE ───────────────────────────────────────────

function loadEnvFile(envPath) {
  if (!existsSync(envPath)) return;
  const text = readFileSync(envPath, 'utf8');
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(raw);
    if (!m || m[1] in process.env) continue;
    let value = m[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[m[1]] = value;
  }
}

function parseArgs(argv) {
  const opts = { mjDir: process.env.MJ_DIR ?? resolve(REPO_ROOT, '..', 'MJ'), dryRun: false, withConfig: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--mj') opts.mjDir = resolve(argv[++i]);
    else if (argv[i] === '--dry-run') opts.dryRun = true;
    else if (argv[i] === '--with-config') opts.withConfig = true;
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  return opts;
}

async function connect(mjDir) {
  loadEnvFile(join(REPO_ROOT, '.env'));
  loadEnvFile(join(mjDir, 'packages', 'MJAPI', '.env'));
  loadEnvFile(join(mjDir, '.env'));

  const require = createRequire(join(mjDir, 'packages', 'SQLServerDataProvider', 'package.json'));
  const mssql = require('mssql');
  const { SQLServerDataProvider, SQLServerProviderConfigData } = await import(
    pathToFileURL(join(mjDir, 'packages', 'SQLServerDataProvider', 'dist', 'index.js')).href
  );

  const database = process.env.DB_DATABASE ?? '';
  if (!database) throw new Error('DB_DATABASE is not set (check environment or --mj MJ/packages/MJAPI/.env).');
  const schema = process.env.MJ_CORE_SCHEMA ?? '__mj';
  const user = process.env.CODEGEN_DB_USERNAME || process.env.DB_USERNAME;
  const password = process.env.CODEGEN_DB_PASSWORD || process.env.DB_PASSWORD;
  const pool = await new mssql.ConnectionPool({
    server: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 1433),
    database,
    user,
    password,
    options: { encrypt: false, trustServerCertificate: true },
    requestTimeout: 120_000,
  }).connect();
  const provider = new SQLServerDataProvider();
  await provider.Config(new SQLServerProviderConfigData(pool, schema, 0, undefined, undefined, false));
  const q = (name) => `[${name.replace(/]/g, ']]')}]`;
  return {
    database,
    schema,
    table: (name) => `${q(schema)}.${q(name)}`,
    quote: q,
    exec: (sql, params) => provider.ExecuteSQL(sql, params ?? null, { description: 'seed-web-studio-icf', isMutation: true }),
    close: () => pool.close(),
  };
}

function toSqlValue(value) {
  if (value === undefined) return null;
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) return JSON.stringify(value);
  return value;
}

async function upsert(db, table, rows, key = ['ID']) {
  if (rows.length === 0) return;
  const cols = Object.keys(rows[0]);
  const batch = Math.max(1, Math.floor(MAX_PARAMS_PER_STATEMENT / cols.length));
  const updatable = cols.filter((c) => c !== 'ID' && !key.includes(c));
  for (let i = 0; i < rows.length; i += batch) {
    const params = {};
    const values = rows.slice(i, i + batch).map((row, r) => {
      return `(${cols.map((c, k) => {
        params[`r${r}c${k}`] = toSqlValue(row[c]);
        return `@r${r}c${k}`;
      }).join(', ')})`;
    });
    const set = updatable.length ? `WHEN MATCHED THEN UPDATE SET ${updatable.map((c) => `t.${db.quote(c)} = s.${db.quote(c)}`).join(', ')}` : '';
    await db.exec(
      `MERGE ${db.table(table)} WITH (HOLDLOCK) AS t USING (VALUES ${values.join(', ')}) AS s (${cols.map(db.quote).join(', ')})
       ON ${key.map((k) => `t.${db.quote(k)} = s.${db.quote(k)}`).join(' AND ')}
       ${set}
       WHEN NOT MATCHED THEN INSERT (${cols.map(db.quote).join(', ')}) VALUES (${cols.map((c) => `s.${db.quote(c)}`).join(', ')});`,
      params,
    );
  }
}

async function scalar(db, sql, params) {
  const rows = await db.exec(sql, params);
  const first = Array.isArray(rows) ? rows[0] : null;
  return first ? Object.values(first)[0] ?? null : null;
}

const CONFIG_TABLE_ORDER = [
  ['brands', 'Brand', '.brands.json'],
  ['brand-kits', 'BrandKit', '.brand-kits.json'],
  ['brand-kit-versions', 'BrandKitVersion', '.brand-kit-versions.json'],
  ['brand-kits-publish', 'BrandKit', '.brand-kits-publish.json'],
  ['files', 'File', '.files.json'],
  ['brand-kit-assets', 'BrandKitAsset', '.brand-kit-assets.json'],
  ['page-domains', 'PageDomain', '.page-domains.json'],
  ['split-tests', 'SplitTest', '.split-tests.json'],
  ['split-test-variants', 'SplitTestVariant', '.split-test-variants.json'],
  ['split-test-goals', 'SplitTestGoal', '.split-test-goals.json'],
  ['pages', 'Page', '.pages.json'],
  ['page-versions', 'PageVersion', '.page-versions.json'],
  ['pages-publish', 'Page', '.pages-publish.json'],
  ['page-domains-default', 'PageDomain', '.page-domains-default.json'],
  ['split-tests-owner', 'SplitTest', '.split-tests-owner.json'],
];

const LOOKUP_ENTITY_TABLE = {
  'MJ: Users': 'User',
  'MJ: File Storage Providers': 'FileStorageProvider',
  'MJ: Entities': 'Entity',
};

async function resolveFieldValue(db, dirPath, val) {
  if (typeof val !== 'string') return val;
  if (val.startsWith('@file:')) {
    return readFileSync(join(dirPath, val.slice(6)), 'utf8');
  }
  if (val.startsWith('@lookup:')) {
    const m = /^@lookup:([^.]+)\.([^=]+)=(.+)$/.exec(val);
    if (!m) throw new Error(`Unsupported @lookup syntax: ${val}`);
    const [, entityName, col, target] = m;
    const tbl = LOOKUP_ENTITY_TABLE[entityName];
    if (!tbl) throw new Error(`Unsupported lookup entity: ${entityName}`);
    const found = await scalar(db, `SELECT TOP 1 ID FROM ${db.table(tbl)} WHERE ${db.quote(col)} = @val`, { val: target });
    if (!found) throw new Error(`Lookup failed: ${val}`);
    return found;
  }
  return val;
}

export async function SyncICFConfigRecords(db) {
  for (const [dirName, tableName, fileName] of CONFIG_TABLE_ORDER) {
    const dirPath = join(REPO_ROOT, 'config', dirName);
    const records = JSON.parse(readFileSync(join(dirPath, fileName), 'utf8'));
    const rows = [];
    for (const rec of records) {
      const row = { ID: rec.primaryKey.ID };
      for (const [k, v] of Object.entries(rec.fields)) {
        row[k] = await resolveFieldValue(db, dirPath, v);
      }
      rows.push(row);
    }
    try {
      await upsert(db, tableName, rows);
    } catch (err) {
      const msg = String(err?.message ?? '');
      if (tableName === 'File' && (msg.includes('block predicate') || msg.includes('PK_File_ID'))) {
        console.warn('  ! Skipping direct SQL MERGE on [File] under active RLS (rows managed via MJAPI / mj sync push).');
        continue;
      }
      throw err;
    }
  }
}

export async function SeedICFWebStudio(db, now = Date.now(), options = {}) {
  const anchoredNow = Math.floor(now / MINUTE_MS) * MINUTE_MS;

  if (options.withConfig) {
    await SyncICFConfigRecords(db);
  }

  // Verify declarative config records are present before seeding high-volume traffic
  const brandExists = await scalar(db, `SELECT COUNT(*) FROM ${db.table('Brand')} WHERE ID = @id`, { id: ICF_WORLD.brandID });
  if (!brandExists) {
    throw new Error('ICF Brand record is missing. Push config/ first (`mj sync push --dir config`) or pass --with-config.');
  }

  const pagesEntityID = await scalar(db, `SELECT ID FROM ${db.table('Entity')} WHERE Name = 'MJ: Pages'`);
  const usersEntityID = await scalar(db, `SELECT ID FROM ${db.table('Entity')} WHERE Name = 'MJ: Users'`);
  if (!pagesEntityID || !usersEntityID) {
    throw new Error('Core MJ: Pages / MJ: Users entities not found.');
  }

  const userIdsByEmail = {};
  for (const nv of ICF_WORLD.namedVisitors) {
    if (nv.UserLookupEmail) {
      const uid = await scalar(db, `SELECT TOP 1 ID FROM ${db.table('User')} WHERE Email = @email`, { email: nv.UserLookupEmail });
      if (uid) userIdsByEmail[nv.UserLookupEmail] = uid;
    }
  }

  // Re-anchor test StartedAt timestamps cleanly relative to `anchoredNow` so day numbers match 28-day curves
  for (const testCfg of Object.values(ICF_WORLD.tests)) {
    await db.exec(`UPDATE ${db.table('SplitTest')} SET StartedAt = @started WHERE ID = @id`, {
      started: new Date(anchoredNow - testCfg.StartedDaysAgo * DAY_MS),
      id: testCfg.ID,
    });
  }

  const traffic = BuildICFTraffic(anchoredNow, { pagesEntityID, usersEntityID, userIdsByEmail });
  await upsert(db, 'Visitor', traffic.Visitors);
  await upsert(db, 'SplitTestAssignment', traffic.Assignments, ['SplitTestID', 'SubjectKey']);
  await upsert(db, 'EngagementEvent', traffic.Events);

  // Prune only stale ICF events for ICF visitors (indexed table vars avoid O(N^2) NOT IN OPENJSON scans)
  await db.exec(
    `DECLARE @v TABLE (ID UNIQUEIDENTIFIER PRIMARY KEY);
     INSERT INTO @v (ID) SELECT DISTINCT CAST([value] AS UNIQUEIDENTIFIER) FROM OPENJSON(@visitors);
     DECLARE @e TABLE (ID UNIQUEIDENTIFIER PRIMARY KEY);
     INSERT INTO @e (ID) SELECT DISTINCT CAST([value] AS UNIQUEIDENTIFIER) FROM OPENJSON(@events);
     DELETE e FROM ${db.table('EngagementEvent')} e
     WHERE EXISTS (SELECT 1 FROM @v v WHERE v.ID = e.VisitorID)
       AND e.PageURL LIKE 'https://${ICF_DOMAIN}/%'
       AND NOT EXISTS (SELECT 1 FROM @e k WHERE k.ID = e.ID);`,
    {
      visitors: JSON.stringify(traffic.Visitors.map((v) => v.ID)),
      events: JSON.stringify(traffic.Events.map((e) => e.ID)),
    },
  );

  const outcomes = CountICFGoalOutcomes(traffic);
  const snapshotRows = [];
  let gIdx = 0;
  for (const testCfg of Object.values(ICF_WORLD.tests)) {
    for (const goal of testCfg.Goals) {
      const arms = outcomes[testCfg.Slug][goal.Name];
      const stats = ComputeArmStatistics(arms, goal.Direction, ICF_WORLD.rngSeed + gIdx++);
      for (const arm of arms) {
        const s = stats[arm.Key];
        snapshotRows.push({
          ID: id(`snapshot:${testCfg.Slug}:${goal.Name}:${arm.Key}`),
          SplitTestID: testCfg.ID,
          SplitTestVariantID: arm.VariantID,
          SplitTestGoalID: goal.ID,
          AssignedCount: arm.Assigned,
          ExposedCount: arm.Exposed,
          ConversionsCount: arm.Conversions,
          ValueSum: 0,
          ConversionRate: s.Rate,
          BayesianProbBeatBest: s.PBest,
          FrequentistPValue: s.PValue,
          CredibleIntervalLow: s.Low,
          CredibleIntervalHigh: s.High,
          SnapshotAt: new Date(anchoredNow),
        });
      }
    }
  }
  await upsert(db, 'SplitTestSnapshot', snapshotRows);

  return {
    Visitors: traffic.Visitors.length,
    Assignments: traffic.Assignments.length,
    EngagementEvents: traffic.Events.length,
    MachineEvents: traffic.Events.filter((e) => e.IsMachineEvent).length,
    Snapshots: snapshotRows.length,
    Outcomes: outcomes,
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.dryRun) {
    const traffic = BuildICFTraffic(Date.now(), { pagesEntityID: 'EP', usersEntityID: 'EU', userIdsByEmail: {} });
    const outcomes = CountICFGoalOutcomes(traffic);
    console.log(`[dry-run] ICF Web Studio traffic plan: ${traffic.Visitors.length} visitors, ${traffic.Assignments.length} assignments, ${traffic.Events.length} events.`);
    console.log(JSON.stringify(outcomes, null, 2));
    return;
  }
  const db = await connect(opts.mjDir);
  try {
    console.log(`🧀 Seeding ICF Web Studio traffic into ${db.database} (schema ${db.schema})...`);
    const summary = await SeedICFWebStudio(db, Date.now(), { withConfig: opts.withConfig });
    console.log(`  Visitors: ${summary.Visitors} · Assignments: ${summary.Assignments} · Events: ${summary.EngagementEvents} (${summary.MachineEvents} machine) · Snapshots: ${summary.Snapshots}`);
    for (const [slug, goals] of Object.entries(summary.Outcomes)) {
      console.log(`  Test [${slug}]:`);
      for (const [goalName, arms] of Object.entries(goals)) {
        console.log(`    ${goalName}: ${arms.map((a) => `${a.Key} ${a.Conversions}/${a.Exposed}`).join(' · ')}`);
      }
    }
    console.log(`✅ Done. SSR URL: /pages/domain/${ICF_DOMAIN}/congress-2027`);
  } finally {
    await db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    () => process.exit(0),
    (err) => {
      console.error(`ICF Web Studio seed failed: ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
      process.exit(1);
    },
  );
}

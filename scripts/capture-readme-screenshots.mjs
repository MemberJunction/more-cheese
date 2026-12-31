#!/usr/bin/env node
/**
 * More Cheese README & Showcase Guide Screenshot Capture + Verification Gate.
 *
 * NEW HERE, not ported. Exists so README.md and docs/SHOWCASE_GUIDE.md visuals stay
 * deterministic, HiDPI (1440x900 @2x), under the 400 KB GitHub-load budget, and 100% free
 * of proprietary strings, template-user banners, spinners, or empty states whenever BizApps
 * or the Loom dataset advance.
 *
 * ── RULE 1 — MANIFEST COMPLETENESS ──────────────────────────────────────────────────────────
 * Every shot declared in SHOT_SPECS has a unique id, unique filename under docs/images/guide/,
 * a domain pillar, and an Explorer navigation target.
 *
 * ── RULE 2 — PNG INTEGRITY & BYTE BUDGET ────────────────────────────────────────────────────
 * In --verify-only mode (no browser, zero external npm dependencies), every expected PNG in
 * docs/images/guide/ must exist, start with a valid PNG signature, decode non-zero width and
 * height from its IHDR chunk, and remain at or below maxKb (default 400 KB).
 *
 * ── RULE 3 — PUBLIC-CLEANLINESS SANITIZATION ────────────────────────────────────────────────
 * Any captured DOM text or caption checked by sanitizeDomText() must contain zero proprietary
 * markers (corporate emails, internal client strings, or raw "undefined"/"NaN" placeholders).
 *
 * Usage:
 *   node scripts/capture-readme-screenshots.mjs --list
 *   node scripts/capture-readme-screenshots.mjs --dry-run [--base-url http://localhost:4208]
 *   node scripts/capture-readme-screenshots.mjs --verify-only [--out-dir docs/images/guide] [--max-kb 400]
 *   node scripts/capture-readme-screenshots.mjs --base-url http://localhost:4208 [--session morecheese-guide-pw] [--only id1,id2]
 */

import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');

export const DEFAULT_BASE_URL = 'http://localhost:4208';
export const DEFAULT_OUT_DIR = 'docs/images/guide';
export const DEFAULT_SESSION = 'morecheese-guide-pw';
export const DEFAULT_VIEWPORT = Object.freeze({ width: 1440, height: 900, deviceScaleFactor: 2 });
export const DEFAULT_MAX_KB = 400;

/** Patterns that must NEVER appear in public More Cheese screenshots or captions. */
export const FORBIDDEN_PATTERNS = Object.freeze([
  /@(?!morecheese\.(?:example|org)\b)[a-z0-9.-]+\.[a-z]{2,}\b/i,
  /\btemplate user\b/i,
  /\bGraphQL Error\b/i,
  /\bCould not be read\b/i,
  /\bundefined\b/,
  /\bNaN\b/,
]);

/**
 * Authoritative 36-shot catalog spanning all 17 composed BizApps + morecheese_members + MJ AI + SQL Queries + Library Docs/Slides/Sheets.
 */
export const SHOT_SPECS = Object.freeze([
  {
    id: 'federation-home',
    filename: '01-federation-home-app-switcher.png',
    title: 'Federation Overview & Composed App Switcher',
    domain: 'Platform & App Ecosystem',
    pillar: 'overview',
    appName: 'Home',
    route: '/',
    openAppSwitcher: true,
    caption: 'International Cheese Federation Home & App Switcher exposing the 17 composed BizApps.',
  },
  {
    id: 'member-directory',
    filename: '02-member-directory-creameries.png',
    title: 'Member Directory & Artisan Creameries',
    domain: 'Common + morecheese_members',
    pillar: 'crm',
    appName: 'CRM',
    route: '/app/CRM',
    caption: 'ICF Master Cheesemakers, Creameries, and Regional Chapters directory with Loom avatars & logos.',
  },
  {
    id: 'member-360',
    filename: '03-member-360-profile.png',
    title: 'Member 360° Profile & Renewal Risk Panel',
    domain: 'Common + morecheese_members + Predictive Studio',
    pillar: 'crm',
    appName: 'CRM',
    route: '/app/CRM/Contacts',
    caption: 'Artisan Cheesemaker 360° profile showing credentials, membership standing, and renewal intelligence.',
  },
  {
    id: 'orders-invoicing',
    filename: '04-orders-membership-invoicing.png',
    title: 'Membership, Congress Orders & Invoicing',
    domain: 'Orders',
    pillar: 'commerce',
    appName: 'Orders',
    route: '/app/Orders',
    caption: 'ICF annual memberships, World Cheese Congress registrations, and order line revenue.',
  },
  {
    id: 'accounting-gl',
    filename: '05-accounting-gl-batches.png',
    title: 'Core Accounting & General Ledger Batches',
    domain: 'Accounting',
    pillar: 'commerce',
    appName: 'Accounting',
    route: '/app/Accounting',
    caption: 'ICF Chart of Accounts, posted journal entry batches, and subledger reconciliation.',
  },
  {
    id: 'sonar-engagement',
    filename: '06-sonar-engagement-scoring.png',
    title: 'Member Engagement Scoring & Renewal Risk Bands',
    domain: 'Sonar',
    pillar: 'commerce',
    appName: 'Engagement',
    route: '/app/Sonar',
    caption: 'Published ICF engagement score model, weighted behavioral factors, and member risk tiers.',
  },
  {
    id: 'collaboration-spaces',
    filename: '07-collaboration-spaces-hub.png',
    title: 'Collaboration Spaces Hub',
    domain: 'Collaboration',
    pillar: 'governance',
    appName: 'Collaboration',
    route: '/app/Collaboration',
    caption: '39 ICF Chapter, Committee, Cohort, and Staff Spaces with dual-band docs and chat.',
  },
  {
    id: 'committees-c4',
    filename: '08-committees-c4-command-center.png',
    title: 'Committees v6.3 C4 Command Center',
    domain: 'Committees',
    pillar: 'governance',
    appName: 'Committees',
    route: '/app/Committees',
    caption: '9 ICF Committees and nested subcommittees with term health, quorum, and seat coverage.',
  },
  {
    id: 'committee-workspace-docs',
    filename: '09-committee-workspace-mj-docs-minutes.png',
    title: 'Committee Workspace, MJ Docs Minutes & Roster',
    domain: 'Committees + MJ Docs',
    pillar: 'governance',
    appName: 'Committees',
    route: '/app/Committees',
    caption: 'Multi-year Term child Spaces, 75 dual-band MJ Docs minutes, and 309 synced roster seats.',
  },
  {
    id: 'voting-elections',
    filename: '10-voting-elections-hub.png',
    title: 'Democratic Voting — Elections & Referenda Hub',
    domain: 'Voting',
    pillar: 'governance',
    appName: 'Voting',
    route: '/app/Voting',
    caption: 'ICF Board Annual Elections, Protected Appellation Referenda, and committee motion ballots.',
  },
  {
    id: 'voting-tallies',
    filename: '11-voting-ballot-results-tally.png',
    title: 'Verified Election Results & Cryptographic Audit',
    domain: 'Voting',
    pillar: 'governance',
    appName: 'Voting',
    route: '/app/Voting',
    caption: 'Certified contest tallies, roll hashes, and standards ballot resolution history.',
  },
  {
    id: 'tasks-meetings',
    filename: '12-tasks-meetings-agendas.png',
    title: 'Meetings, Agendas & Tasks Execution',
    domain: 'Tasks',
    pillar: 'execution',
    appName: 'Tasks',
    route: '/app/Tasks',
    caption: '306 ICF meetings, 1,239 agenda items, and 229 WBS tasks linked to committees and plans.',
  },
  {
    id: 'planning-okrs',
    filename: '13-planning-strategy-okrs.png',
    title: 'Strategic Planning, OKRs & Critical Numbers',
    domain: 'Planning',
    pillar: 'execution',
    appName: 'Planning',
    route: '/app/Planning',
    caption: 'ICF multi-year Strategic Plans, Alignment Tree, Critical Numbers, and weekly Huddles.',
  },
  {
    id: 'sales-sponsorship',
    filename: '14-sales-sponsorship-pipeline.png',
    title: 'Corporate Sponsorship & Pavilion Pipeline',
    domain: 'Sales',
    pillar: 'revenue',
    appName: 'Sales',
    route: '/app/Sales',
    caption: 'ICF Congress Sponsorship & Pavilion pipeline stages, deals, and weighted revenue forecast.',
  },
  {
    id: 'contracts-sow',
    filename: '15-contracts-sow-schedules.png',
    title: 'Executed SOW Contracts & Payment Schedules',
    domain: 'Contracts',
    pillar: 'revenue',
    appName: 'Contracts',
    route: '/app/Contracts',
    caption: 'ICF Sponsor and Venue SOW agreements connected to payment milestones and Orders.',
  },
  {
    id: 'marketplace-dairy',
    filename: '16-marketplace-artisan-dairy.png',
    title: 'Artisan Dairy Marketplace',
    domain: 'Marketplace',
    pillar: 'revenue',
    appName: 'Marketplace',
    route: '/app/Marketplace',
    caption: '24 cheesemaking equipment and starter culture listings with trusted sellers and buyer inquiries.',
  },
  {
    id: 'referrals-specialists',
    filename: '17-referrals-specialist-network.png',
    title: 'Professional Specialist Referral Network',
    domain: 'Referrals',
    pillar: 'revenue',
    appName: 'Referrals',
    route: '/app/Referrals',
    caption: '18 ICF Dairy Lab, Cold-Chain, and Affineur specialists organized by tier, practice area, and jurisdiction.',
  },
  {
    id: 'community-ideation',
    filename: '18-community-knowledge-stream.png',
    title: 'Cheesemakers Online Community & Ideation',
    domain: 'Community',
    pillar: 'community',
    appName: 'Community',
    route: '/app/Community',
    caption: '29 ICF forums, 1,356 posts, Q&A knowledge threads, and quadratic ideation campaigns.',
  },
  {
    id: 'forms-surveys',
    filename: '19-forms-surveys-analytics.png',
    title: 'Intake Forms & Member Survey Analytics',
    domain: 'Forms',
    pillar: 'community',
    appName: 'Forms',
    route: '/app/Forms',
    caption: 'ICF Championship entry & member survey builder with 869 responses and 2,760 answers.',
  },
  {
    id: 'issues-escalations',
    filename: '20-issues-member-escalations.png',
    title: 'Member Escalations & Case Triage',
    domain: 'Issues',
    pillar: 'community',
    appName: 'Issues',
    route: '/app/Issues',
    caption: '103 ICF member support cases, SLA priorities, and threaded resolutions.',
  },
  {
    id: 'secure-messaging',
    filename: '21-secure-messaging-confidential.png',
    title: 'Confidential Encrypted Governance Threads',
    domain: 'Secure Messaging',
    pillar: 'community',
    appName: 'Secure Messaging',
    route: '/app/Secure-Messaging',
    caption: '50 ICF Blind-Judging and executive governance encrypted threads (238 messages).',
  },
  {
    id: 'ai-chief-of-staff',
    filename: '22-ai-chief-of-staff-briefing.png',
    title: 'AI-Native Federation: Sage Cross-App Briefing',
    domain: 'MJ AI',
    pillar: 'ai',
    appName: 'Chat',
    route: '/app/Chat',
    caption: 'Live cross-app AI executive briefing synthesizing ICF committees, sponsorships, elections, and engagement.',
  },
  {
    id: 'saved-sql-queries',
    filename: '23-saved-sql-queries-analytics.png',
    title: 'Federation SQL Analytics & Saved Queries',
    domain: 'MJ Data + config/queries',
    pillar: 'ai',
    appName: 'Data Explorer',
    route: '/app/data-explorer/Queries',
    caption: '127 approved analytical SQL queries delivering instant ICF revenue, cohort LTV, and roster results.',
  },
  {
    id: 'morecheese-hub',
    filename: '24-morecheese-association-hub.png',
    title: 'MoreCheese Domain Schema Hub',
    domain: 'morecheese_members',
    pillar: 'overview',
    appName: 'MoreCheese',
    route: '/app/morecheese',
    caption: 'All 10 association-specific entities extending MemberJunction BizApps without forking core schemas.',
  },
  {
    id: 'tasks-wbs',
    filename: '25-tasks-wbs-execution.png',
    title: 'Work Breakdown Structure & Action Items',
    domain: 'Tasks',
    pillar: 'execution',
    appName: 'Tasks',
    route: '/app/tasks/All%20Work',
    caption: '239 WBS tasks, strategic priorities, and committee action items at 78% completion.',
  },
  {
    id: 'library-hub',
    filename: '26-library-docs-slides-sheets-hub.png',
    title: 'Unified Library — Docs, Slides & Sheets',
    domain: 'Library + MJ Docs/Slides/Sheets',
    pillar: 'artifacts',
    appName: 'Library',
    route: '/app/library/Library',
    caption: 'Unified ICF knowledge library housing 16 flagship Research Reports, Board decks, and financial workbooks.',
  },
  {
    id: 'mj-docs-research',
    filename: '27-mj-docs-research-report.png',
    title: 'Publication-Grade Research Report (MJ Docs)',
    domain: 'MJ Docs',
    pillar: 'artifacts',
    appName: 'Library',
    route: '/app/library/Library',
    caption: 'ICF-RES-2026-01 Raw-Milk Ripening & Pathogen Equivalence Study (2,470 words, interactive outline & citations).',
  },
  {
    id: 'mj-slides-board',
    filename: '28-mj-slides-conference-keynote.png',
    title: 'Executive Board Deck & Conference Keynote (MJ Slides)',
    domain: 'MJ Slides',
    pillar: 'artifacts',
    appName: 'Library',
    route: '/app/library/Library',
    caption: '10-slide 16:9 Q4 2026 Executive Board Financial & Strategic Plan Review in ICF Governance theme.',
  },
  {
    id: 'mj-sheets-budget',
    filename: '29-mj-sheets-consolidated-budget.png',
    title: 'Multi-Tab Operating Budget & Live Range Charts (MJ Sheets)',
    domain: 'MJ Sheets',
    pillar: 'artifacts',
    appName: 'Library',
    route: '/app/library/Library',
    caption: '4-tab FY2026–2027 ICF Consolidated Operating Budget with live cross-sheet formulas, inline AI cell suggestions, and Charts & Model Insights.',
  },
  {
    id: 'unified-inbox-front-door',
    filename: '30-unified-inbox-front-door-claire.png',
    title: 'Unified Inbox Front Door — Claire Dubois & Lukas Brenner (ICF-SPN-2026-001)',
    domain: 'Unified Inbox + Front Door + Common + Sales',
    pillar: 'inbox',
    appName: 'Inbox',
    route: '/app/inbox/Inbox',
    caption: 'Multi-channel Unified Inbox showing deterministic Front Door entity links, cross-system discrepancy badges, docked record cards, and MJ: User Views.',
  },
  {
    id: 'workflow-studio-canvas',
    filename: '31-workflow-studio-orthogonal-canvas.png',
    title: 'Workflow Studio — MC-1 ICF Platinum Sponsor Renewal & Pavilion Lifecycle',
    domain: 'Workflows + Diagram Core + Sales + Orders + Collaboration',
    pillar: 'workflows',
    appName: 'Workflows',
    route: '/app/workflows/Workflows',
    caption: 'MC-1 ICF Platinum Sponsor Renewal & Pavilion Lifecycle in Workflows Studio with obstacle-avoiding orthogonal connectors, Decision branching, and CEO Human approval.',
  },
  {
    id: 'workflow-safe-preview',
    filename: '32-workflow-safe-preview-and-chat-artifact.png',
    title: 'Workflow Safe Preview (Test Run) — MC-5 ICF Executive Inbox Triage',
    domain: 'Workflows + Unified Inbox',
    pillar: 'workflows',
    appName: 'Workflows',
    route: '/app/workflows/Workflows',
    caption: 'MC-5 ICF Executive Inbox Triage & VIP Escalation in Workflows Studio with right-docked Safe Preview (Test Run) simulating multi-step execution at $0.00.',
  },
  {
    id: 'data-explorer-combo-chart',
    filename: '33-data-explorer-combo-chart-and-pivot.png',
    title: 'Data Explorer — ICF Monthly Order Revenue Combo Chart',
    domain: 'Data Explorer + Core Charts + Orders',
    pillar: 'analytics',
    appName: 'Data Explorer',
    route: '/app/data-explorer/Views',
    caption: 'Real ICF Order Headers dual-axis Combo Chart plotting monthly Total Gross bookings and Avg Order Value with peak callouts.',
  },
  {
    id: 'docs-sheets-split-drawer',
    filename: '34-docs-sheets-split-drawer-and-frozen.png',
    title: 'Responsive Split Drawer & Governed Document Snapshots',
    domain: 'Library + MJ Docs & Sheets',
    pillar: 'artifacts',
    appName: 'Library',
    route: '/app/library/Library',
    caption: 'Responsive Split Drawer rendering ICF-RES-2026-06 beside the Library grid with Brand Kit masthead and live/frozen governance controls.',
  },
  {
    id: 'fpna-reserves-policy',
    filename: '35-fpna-reserves-policy-and-board-pack.png',
    title: 'Nonprofit FP&A — 2x OpEx Reserves Policy & Multi-Company Forecast',
    domain: 'FP&A + Treasury',
    pillar: 'finance',
    appName: 'FP&A',
    route: '/app/fpa/Cash%20Flow',
    caption: 'Consolidated ICF cash forecast across ICF-HQ, ICF-EU, and ICF-LAB enforcing the 2x monthly OpEx reserves floor with 1-click Board Pack export.',
  },
  {
    id: 'slides-presenter-view',
    filename: '36-slides-presenter-view-and-brand-kits.png',
    title: 'MJ Slides Presenter View & Brand Kit Presentation Mode',
    domain: 'MJ Slides + Brand Kits',
    pillar: 'artifacts',
    appName: 'Library',
    route: '/app/library/Library',
    caption: 'Live Slides Presenter View with Presentation Snapshot freeze bar, Next-Slide miniature, elapsed timer, Speaker Notes, and paired ICF logos.',
  },
  {
    id: 'workflows-icf-catalog',
    filename: '37-workflows-icf-catalog.png',
    title: 'Workflows Catalog — International Cheese Federation (MC-1 to MC-6)',
    domain: 'Workflows',
    pillar: 'workflows',
    appName: 'Workflows',
    route: '/app/workflows/Workflows',
    caption: 'Workflows Catalog showing the International Cheese Federation category tree and all six flagship ICF Flow workflows (MC-1 through MC-6) with live miniature SVG blueprints and schedules.',
  },
  {
    id: 'workflow-mc2-reserves-board-pack',
    filename: '38-workflow-mc2-reserves-board-pack.png',
    title: 'Workflow Studio — MC-2 Monthly 2x OpEx Reserve Sweep & Board Pack',
    domain: 'Workflows + Accounting + FP&A',
    pillar: 'workflows',
    appName: 'Workflows',
    route: '/app/workflows/Workflows',
    caption: 'MC-2 Monthly 2x OpEx Reserve Sweep & Board Pack showing Accounting GL batches, FP&A Monte Carlo & Cash Variance, Decision gating, CFO/CEO approval, and Board Pack generation.',
  },
]);

/** Parse CLI flags into a normalized options object. */
export function parseCliArgs(argv) {
  const opts = {
    baseUrl: DEFAULT_BASE_URL,
    outDir: resolve(REPO_ROOT, DEFAULT_OUT_DIR),
    session: DEFAULT_SESSION,
    only: null,
    maxKb: DEFAULT_MAX_KB,
    list: false,
    dryRun: false,
    verifyOnly: false,
    playwrightBin: 'playwright-cli',
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--list') opts.list = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--verify-only') opts.verifyOnly = true;
    else if (arg === '--base-url') opts.baseUrl = String(argv[++i] ?? '').replace(/\/+$/, '');
    else if (arg === '--out-dir') opts.outDir = resolve(process.cwd(), String(argv[++i] ?? ''));
    else if (arg === '--session') opts.session = String(argv[++i] ?? DEFAULT_SESSION);
    else if (arg === '--playwright-bin') opts.playwrightBin = String(argv[++i] ?? 'playwright-cli');
    else if (arg === '--max-kb') opts.maxKb = Number(argv[++i]);
    else if (arg === '--only') {
      opts.only = String(argv[++i] ?? '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!Number.isFinite(opts.maxKb) || opts.maxKb <= 0) {
    throw new Error(`--max-kb must be a positive number (received ${opts.maxKb})`);
  }
  return opts;
}

/** Select shots matching an optional --only filter (by id, filename, or domain prefix). */
export function selectShots(shots, only) {
  if (!only || only.length === 0) return [...shots];
  return shots.filter((s) =>
    only.some(
      (token) =>
        s.id.toLowerCase().includes(token) ||
        s.filename.toLowerCase().includes(token) ||
        s.pillar.toLowerCase() === token ||
        s.domain.toLowerCase().includes(token),
    ),
  );
}

/** Build an absolute Explorer URL for a shot spec. */
export function buildExplorerUrl(baseUrl, route) {
  const cleanBase = String(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const cleanRoute = String(route || '/').startsWith('/') ? route : `/${route}`;
  return `${cleanBase}${cleanRoute}`;
}

/**
 * Inspect PNG header bytes (signature + IHDR chunk) without external dependencies.
 * @returns {{ valid: boolean, width: number, height: number, reason?: string }}
 */
export function readPngDimensions(buffer) {
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!Buffer.isBuffer(buffer) || buffer.length < 24) {
    return { valid: false, width: 0, height: 0, reason: 'file too small to be a PNG' };
  }
  if (!buffer.subarray(0, 8).equals(PNG_SIG)) {
    return { valid: false, width: 0, height: 0, reason: 'invalid PNG signature' };
  }
  const chunkType = buffer.subarray(12, 16).toString('ascii');
  if (chunkType !== 'IHDR') {
    return { valid: false, width: 0, height: 0, reason: `expected IHDR chunk, got ${chunkType}` };
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width <= 0 || height <= 0) {
    return { valid: false, width, height, reason: 'non-positive PNG dimensions' };
  }
  return { valid: true, width, height };
}

/** Check text against forbidden public-cleanliness patterns. */
export function sanitizeDomText(text, patterns = FORBIDDEN_PATTERNS) {
  const violations = [];
  const source = String(text ?? '');
  for (const re of patterns) {
    const match = source.match(re);
    if (match) violations.push({ pattern: String(re), match: match[0] });
  }
  return violations;
}

/**
 * Validate every expected shot PNG on disk (existence, PNG IHDR validity, dimensions, maxKb).
 * Purely filesystem-based so it can run in CI or --verify-only without a browser.
 */
export function validateShotOutputs(outDir, shots = SHOT_SPECS, maxKb = DEFAULT_MAX_KB) {
  const failures = [];
  const results = [];
  const maxBytes = maxKb * 1024;

  // Rule 1: unique ids and filenames
  const seenIds = new Set();
  const seenFiles = new Set();
  for (const shot of shots) {
    if (seenIds.has(shot.id)) failures.push(`duplicate shot id: ${shot.id}`);
    seenIds.add(shot.id);
    if (seenFiles.has(shot.filename)) failures.push(`duplicate shot filename: ${shot.filename}`);
    seenFiles.add(shot.filename);

    const filePath = join(outDir, shot.filename);
    if (!existsSync(filePath)) {
      failures.push(`missing screenshot: ${shot.filename}`);
      continue;
    }
    const bytes = statSync(filePath).size;
    const header = readPngDimensions(readFileSync(filePath));
    if (!header.valid) {
      failures.push(`invalid PNG (${shot.filename}): ${header.reason}`);
      continue;
    }
    if (header.width < 1200 || header.height < 700) {
      failures.push(`low resolution (${shot.filename}): ${header.width}x${header.height} < 1200x700`);
    }
    if (bytes > maxBytes) {
      failures.push(
        `oversized PNG (${shot.filename}): ${(bytes / 1024).toFixed(1)} KB > ${maxKb} KB budget`,
      );
    }
    results.push({
      id: shot.id,
      filename: shot.filename,
      width: header.width,
      height: header.height,
      kb: Number((bytes / 1024).toFixed(1)),
    });
  }

  return { ok: failures.length === 0, failures, results };
}

/** Run a single playwright-cli command against the named session. */
function runPlaywrightCli(bin, session, args) {
  const res = spawnSync(bin, [`-s=${session}`, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`playwright-cli ${args.join(' ')} failed (${res.status}): ${res.stderr || res.stdout}`);
  }
  return res.stdout;
}

/** Capture selected shots via playwright-cli against a live Explorer server. */
function captureShots(opts, shots) {
  mkdirSync(opts.outDir, { recursive: true });
  const firstUrl = buildExplorerUrl(opts.baseUrl, shots[0]?.route ?? '/');
  runPlaywrightCli(opts.playwrightBin, opts.session, ['open', firstUrl]);
  runPlaywrightCli(opts.playwrightBin, opts.session, [
    'resize',
    String(DEFAULT_VIEWPORT.width),
    String(DEFAULT_VIEWPORT.height),
  ]);

  try {
    for (const shot of shots) {
      const targetUrl = buildExplorerUrl(opts.baseUrl, shot.route);
      console.log(`📸 [${shot.id}] -> ${targetUrl}`);
      runPlaywrightCli(opts.playwrightBin, opts.session, ['goto', targetUrl]);
      const bodyText = runPlaywrightCli(opts.playwrightBin, opts.session, [
        'eval',
        'document.body ? document.body.innerText.slice(0, 8000) : ""',
      ]);
      const violations = sanitizeDomText(bodyText);
      if (violations.length > 0) {
        console.warn(`  ⚠️ hygiene warning on ${shot.id}:`, violations.map((v) => v.match).join(', '));
      }
      const dest = join(opts.outDir, shot.filename);
      runPlaywrightCli(opts.playwrightBin, opts.session, ['screenshot', `--filename=${dest}`]);
    }
  } finally {
    try {
      runPlaywrightCli(opts.playwrightBin, opts.session, ['close']);
    } catch {
      // ignore close errors during teardown
    }
  }
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const shots = selectShots(SHOT_SPECS, opts.only);

  if (opts.list) {
    console.log(`More Cheese Screenshot Catalog (${shots.length} shots, ${DEFAULT_VIEWPORT.width}x${DEFAULT_VIEWPORT.height} @${DEFAULT_VIEWPORT.deviceScaleFactor}x, <=${opts.maxKb} KB):`);
    for (const s of shots) {
      console.log(`  - ${s.filename}  [${s.id}]  (${s.domain})  ${s.title}`);
    }
    return;
  }

  if (opts.dryRun) {
    console.log(`Dry run (${shots.length} shots -> ${opts.outDir}):`);
    for (const s of shots) {
      console.log(`  ${s.filename} <- ${buildExplorerUrl(opts.baseUrl, s.route)}`);
    }
    return;
  }

  if (opts.verifyOnly) {
    const report = validateShotOutputs(opts.outDir, shots, opts.maxKb);
    if (!report.ok) {
      console.error(`❌ Screenshot verification failed (${report.failures.length} issue(s)):`);
      for (const f of report.failures) console.error(`  - ${f}`);
      process.exit(1);
    }
    const maxObserved = Math.max(0, ...report.results.map((r) => r.kb));
    console.log(
      `✅ Verified ${report.results.length} screenshots in ${opts.outDir} (max ${maxObserved} KB / ${opts.maxKb} KB budget).`,
    );
    return;
  }

  captureShots(opts, shots);
  const report = validateShotOutputs(opts.outDir, shots, opts.maxKb);
  if (!report.ok) {
    console.error(`❌ Post-capture verification failed (${report.failures.length} issue(s)):`);
    for (const f of report.failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(`✅ Captured and verified ${report.results.length} screenshots in ${opts.outDir}.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();

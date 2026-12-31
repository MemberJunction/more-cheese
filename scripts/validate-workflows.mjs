#!/usr/bin/env node
/**
 * More Cheese Workflows Dogfood Validation Gate.
 *
 * Validates all flagship ICF MJ Flow workflows under `metadata/` and their
 * Safe Preview fixtures under `data/workflows/icf-preview-fixtures.json` using
 * Node 24 built-ins only (so it runs cleanly in CI before `npm ci`).
 *
 * Checks:
 *  1. `metadata/.mj-sync.json` `directoryOrder` covers every metadata directory on disk.
 *  2. Global UUID uniqueness across all workflow metadata records (categories, prompts,
 *     prompt models, agents, steps, paths, scheduled jobs).
 *  3. Flow DAG structural soundness: exactly 1 `StartingStep`, zero dangling path targets,
 *     100% reachability, zero cycles, zero ambiguous unconditional forks, valid `StepType`
 *     configurations (`Decision`, `Human`, `Wait`, `External`, `ForEach`, `Prompt`, `Action`,
 *     `Sub-Agent`), valid `decisions.<key>.<question>.<field>` path conditions, non-overlapping
 *     canvas geometry, and concise non-clipping edge labels (2–4 words, <= 26 chars; strictly
 *     within the 2–5 word / <= 36 char visual pill ceiling).
 *  4. Every Flow workflow carries a valid TB `TypeConfiguration.diagram` overlay (§2.5.1, §5.9)
 *     with `SchemaVersion: 1`, `Direction: 'TB'`, lowercase step/path UUID keys, mirrored node
 *     geometry, decision diamonds exclusively on Decision / multi-branch steps, at least 3
 *     shaded phase zone boxes (`GroupsByID`) with allowlisted semantic MJ `AccentToken` names,
 *     at least 2 non-overlapping callout/sticky annotations (`AnnotationsByID`) restricted to
 *     §2.5.1 fields, and zero hardcoded CSS colors or primitive tokens.
 *  5. Every `@file:` prompt template exists and compiles cleanly under Nunjucks syntax rules
 *     (zero-dep strict lexer/parser + real `nunjucks.compile()` whenever resolvable).
 *  6. Scheduled jobs link cleanly to shipped Flow agents with valid 6-field cron expressions
 *     and `RunImmediatelyIfNeverRun: false`.
 *  7. `data/workflows/icf-preview-fixtures.json` covers every flagship workflow (MC-1..MC-6),
 *     references real step IDs, and cross-checks canonical ICF IDs against `generated/`,
 *     `data/inbox/`, and `metadata/record-processes/`.
 *  8. Strict ICF public-cleanliness hygiene (zero personal/proprietary strings, emails, or
 *     competitor branding).
 *  9. ICF Library Diagram artifacts (`metadata/artifacts/.diagrams.json` + `metadata/artifacts/diagrams/*.json`):
 *     valid SchemaVersion 2 `DiagramDocument` structure (§2.3), semantic MJ tokens only, valid
 *     UUIDs & collection links in `metadata/collections/.icf-library-collections.json`, exact
 *     SHA-256 `ContentHash` / `ContentSizeBytes`, non-overlapping geometry, crisp 2–5 word edge
 *     labels, ER schema/FK/SQL-zone parity against `packages/Entities/src/generated/entities/*.ts`
 *     and `data/domain.json`, and zero personal data or third-party branding.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, '..');

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const LOWERCASE_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const LOWERCASE_SLUG_REGEX = /^[a-z][a-z0-9-]*$/;
const RESERVED_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const DECISION_KEY_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;
const VALID_STEP_TYPES = new Set([
  'Action',
  'Custom',
  'Decision',
  'External',
  'ForEach',
  'Human',
  'Prompt',
  'Sub-Agent',
  'Wait',
  'While',
]);
const DECISION_ALLOWED_FIELDS = Object.freeze({
  Likelihood: new Set(['probability']),
  Choice: new Set(['value', 'confidence', 'probabilities']),
  Score: new Set(['value', 'confidence', 'probabilities']),
});
const MAX_EDGE_LABEL_LENGTH = 26;
const MIN_EDGE_LABEL_WORDS = 2;
const MAX_EDGE_LABEL_WORDS = 4;
const MIN_VERTICAL_STEP_GUTTER = 100;
const MIN_DIAGRAM_GROUPS = 3;
const MIN_DIAGRAM_ANNOTATIONS = 2;
const CRON_6_FIELD_REGEX = /^(\S+\s+){5}\S+$/;
const NON_ICF_EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@(?!morecheese\.(?:example|org)\b|lakemail\.example\b|quillpost\.example\b|mailhaven\.example\b|postfield\.example\b|bluebarn\.example\b|alpinevat\.example\b|normandieculture\.example\b|glacierchain\.example\b|reedmeredairysystems\.example\b|verhoevendaughtersfine\.example\b|fernholtdairy\.example\b|nowhere\.com\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/gi;
const SECRET_MARKER_REGEX = /\b(client-secret|sk-proj-[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/gi;
const FORBIDDEN_BRANDING_REGEX = new RegExp(`\\b(${['vis' + 'io', 'lucid' + 'chart'].join('|')})\\b`, 'gi');
const FORBIDDEN_PERSONAL_DATA_REGEX = new RegExp(`\\b(${['am' + 'ith', 'blue' + '\\s+cyp' + 'ress'].join('|')})\\b`, 'gi');
const LIBRARY_DIAGRAM_MIN_COUNT = 3;
const LIBRARY_DIAGRAM_MIN_EDGE_WORDS = 2;
const LIBRARY_DIAGRAM_MAX_EDGE_WORDS = 5;
const LIBRARY_DIAGRAM_MAX_EDGE_LENGTH = 36;
const LIBRARY_DIAGRAM_SHAPES = new Set([
  'process',
  'decision',
  'start-end',
  'database',
  'note',
  'swimlane',
  'group',
  'subprocess',
  'data',
  'document',
  'actor',
  'manual-operation',
  'sticky',
  'callout',
  'page-reference',
  'lifeline',
  'table',
  'card',
  'custom',
]);
const LIBRARY_DIAGRAM_DIRECTIONS = new Set(['vertical', 'horizontal']);
const LIBRARY_DIAGRAM_PRESETS = new Set(['workflow', 'lifecycle', 'sequence', 'dataflow', 'erd']);
const LIBRARY_DIAGRAM_SIDES = new Set(['left', 'right', 'top', 'bottom', 'auto']);
const LIBRARY_DIAGRAM_LINE_STYLES = new Set(['solid', 'dashed', 'dotted']);
const LIBRARY_DIAGRAM_CARDINALITIES = new Set(['zero-or-one', 'one', 'zero-or-many', 'one-or-many']);
const LIBRARY_DIAGRAM_TONES = new Set(['neutral', 'brand', 'success', 'warning', 'error', 'info']);
const LIBRARY_DIAGRAM_CARD_DISPLAYS = new Set(['kpi', 'summary', 'table']);
const LIBRARY_DIAGRAM_SEMANTIC_KINDS = new Set(['flowchart', 'erd', 'sequence', 'er', 'class', 'state']);
const VAR_TOKEN_REGEX = /^var\(\s*(--[a-zA-Z0-9-]+)\s*\)$/;
const HARDCODED_CSS_COLOR_FUNC_REGEX = /\b(?:rgba?|hsla?|hwb|oklab|oklch|lab|lch|color|color-mix|light-dark)\s*\(/i;
const HARDCODED_HEX_ANY_REGEX = /(?:^|[^A-Za-z0-9_-])#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?=$|[^A-Za-z0-9_-])/;
const HARDCODED_HEX_LONG_REGEX = /(?:^|[^A-Za-z0-9_-])#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?=$|[^A-Za-z0-9_-])/;
const PROSE_COLOR_EXEMPT_KEYS = new Set(['Text', 'Label']);
// Allowlist of real MJ semantic accent tokens defined in both MJ `_tokens.scss` and
// `@memberjunction/diagram-core` headless light/dark role tables.
const ALLOWED_SEMANTIC_ACCENT_TOKENS = new Set([
  '--mj-brand-primary',
  '--mj-brand-secondary',
  '--mj-brand-accent',
  '--mj-status-info',
  '--mj-status-info-border',
  '--mj-status-info-text',
  '--mj-status-success',
  '--mj-status-success-border',
  '--mj-status-success-text',
  '--mj-status-warning',
  '--mj-status-warning-border',
  '--mj-status-warning-text',
  '--mj-status-error',
  '--mj-status-error-border',
  '--mj-status-error-text',
  '--mj-border-default',
  '--mj-border-strong',
  '--mj-text-secondary',
  '--mj-text-muted',
]);
const ALLOWED_SEMANTIC_THEME_TOKENS = new Set([
  ...ALLOWED_SEMANTIC_ACCENT_TOKENS,
  '--mj-bg-page',
  '--mj-bg-canvas',
  '--mj-bg-surface',
  '--mj-bg-surface-elevated',
  '--mj-bg-surface-card',
  '--mj-bg-surface-sunken',
  '--mj-border-subtle',
  '--mj-text-primary',
  '--mj-text-inverse',
  '--mj-status-info-bg',
  '--mj-status-success-bg',
  '--mj-status-warning-bg',
  '--mj-status-error-bg',
]);

const DIAGRAM_TOP_LEVEL_KEYS = new Set([
  'SchemaVersion',
  'Direction',
  'Theme',
  'NodesByStepID',
  'EdgesByPathID',
  'GroupsByID',
  'AnnotationsByID',
]);
const DIAGRAM_THEME_KEYS = new Set(['BrandKitID', 'BrandKitVersionID', 'PresetID', 'Appearance', 'Tokens']);
const DIAGRAM_NODE_KEYS = new Set(['Position', 'Size', 'GroupID', 'Shape', 'Collapsed', 'AccentToken']);
const DIAGRAM_EDGE_KEYS = new Set(['Routing', 'Waypoints', 'LabelPlacement']);
// Strictly matches §2.5.1 group fields (including `AccentToken`, recorded in §2.5.1 for
// semantic phase zone tinting and projected to `DiagramGroup.AccentColor` in PR1-M07;
// raw `AccentColor` is intentionally disallowed in persisted overlays).
const DIAGRAM_GROUP_KEYS = new Set([
  'ID',
  'Kind',
  'Label',
  'Position',
  'Size',
  'ParentGroupID',
  'Orientation',
  'AccentToken',
]);
// Strictly matches §2.5.1 annotation fields (no unapproved `Tone` or `Locked` fields).
const DIAGRAM_ANNOTATION_KEYS = new Set(['ID', 'Kind', 'Text', 'Position', 'Size', 'Anchor']);
const DIAGRAM_SHAPES = new Set([
  'start-end',
  'process',
  'decision',
  'subprocess',
  'manual-operation',
  'document',
  'data',
  'database',
  'actor',
  'note',
  'custom',
]);
const DIAGRAM_ROUTINGS = new Set(['orthogonal', 'curved', 'straight']);
const DIAGRAM_LABEL_PLACEMENTS = new Set(['start', 'middle', 'end']);
const DIAGRAM_GROUP_KINDS = new Set(['group', 'swimlane']);
const DIAGRAM_ANNOTATION_KINDS = new Set(['callout', 'sticky', 'label']);
const DIAGRAM_APPEARANCES = new Set(['system', 'light', 'dark']);

function buildExtraDenylistRegex() {
  const raw = String(process.env.MORE_CHEESE_EXTRA_DENYLIST ?? '').trim();
  if (!raw) return null;
  const terms = raw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return terms.length > 0 ? new RegExp(`\\b(${terms.join('|')})\\b`, 'gi') : null;
}

const NUNJUCKS_BLOCK_OPENERS = new Map([
  ['if', 'endif'],
  ['for', 'endfor'],
  ['block', 'endblock'],
  ['macro', 'endmacro'],
  ['call', 'endcall'],
  ['filter', 'endfilter'],
  ['raw', 'endraw'],
  ['verbatim', 'endverbatim'],
]);
const NUNJUCKS_BLOCK_CLOSERS = new Set(NUNJUCKS_BLOCK_OPENERS.values());

/**
 * Strict zero-dependency Nunjucks syntax checker.
 * Validates delimiter balance, tag hygiene, block nesting (`if`/`endif`, `for`/`endfor`, `raw`/`endraw`),
 * and rejects unescaped nested `{{` / `{%` inside expressions or tags.
 */
export function validateNunjucksTemplateSyntax(source, label = 'template') {
  const errors = [];
  if (typeof source !== 'string' || source.trim().length === 0) {
    return [`${label}: template source is empty`];
  }

  let i = 0;
  let inRaw = false;
  const blockStack = [];

  while (i < source.length) {
    const two = source.slice(i, i + 2);
    if (inRaw) {
      if (two === '{%') {
        const end = source.indexOf('%}', i + 2);
        if (end === -1) {
          errors.push(`${label}: unclosed {% tag while inside raw block at offset ${i}`);
          break;
        }
        const inner = source.slice(i + 2, end).replace(/^-|-$/g, '').trim();
        const kw = inner.split(/\s+/)[0];
        if (kw === 'endraw' || kw === 'endverbatim') {
          const expected = blockStack.pop();
          if (expected && expected.closer !== kw) {
            errors.push(`${label}: mismatched raw closer '${kw}' (expected '${expected.closer}')`);
          }
          inRaw = false;
        }
        i = end + 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (two === '{{' || two === '{%' || two === '{#') {
      const closeDelim = two === '{{' ? '}}' : two === '{%' ? '%}' : '#}';
      const end = source.indexOf(closeDelim, i + 2);
      if (end === -1) {
        errors.push(`${label}: unclosed '${two}' delimiter at offset ${i}`);
        break;
      }
      const rawInner = source.slice(i + 2, end);
      if (two !== '{#' && (rawInner.includes('{{') || rawInner.includes('{%'))) {
        errors.push(`${label}: nested unescaped delimiter inside '${two}...${closeDelim}' at offset ${i}`);
      }
      const inner = rawInner.replace(/^-|-$/g, '').trim();
      if (two === '{{') {
        if (inner.length === 0) {
          errors.push(`${label}: empty Nunjucks variable expression '{{ }}' at offset ${i}`);
        } else if (/[{}]/.test(inner)) {
          errors.push(`${label}: stray brace inside '{{ ${inner} }}' at offset ${i}`);
        }
      } else if (two === '{%') {
        if (inner.length === 0) {
          errors.push(`${label}: empty Nunjucks tag '{% %}' at offset ${i}`);
        } else {
          const kw = inner.split(/\s+/)[0];
          if (NUNJUCKS_BLOCK_OPENERS.has(kw)) {
            const closer = NUNJUCKS_BLOCK_OPENERS.get(kw);
            blockStack.push({ opener: kw, closer, offset: i });
            if (kw === 'raw' || kw === 'verbatim') {
              inRaw = true;
            }
          } else if (NUNJUCKS_BLOCK_CLOSERS.has(kw)) {
            const top = blockStack.pop();
            if (!top) {
              errors.push(`${label}: unexpected closing tag '{% ${kw} %}' with no matching opener at offset ${i}`);
            } else if (top.closer !== kw) {
              errors.push(`${label}: mismatched closing tag '{% ${kw} %}' (expected '{% ${top.closer} %}' for '${top.opener}')`);
            }
          }
        }
      }
      i = end + 2;
      continue;
    }

    if (two === '}}' || two === '%}' || two === '#}') {
      errors.push(`${label}: unmatched closing delimiter '${two}' at offset ${i}`);
      i += 2;
      continue;
    }

    i += 1;
  }

  for (const unclosed of blockStack) {
    errors.push(`${label}: unclosed block '{% ${unclosed.opener} %}' (missing '{% ${unclosed.closer} %}')`);
  }

  return errors;
}

/** Optional live `nunjucks.compile()` check when `nunjucks` is resolvable from node_modules. */
export function tryCompileWithNunjucks(source, label, searchDirs = [DEFAULT_ROOT]) {
  let nunjucks = null;
  for (const dir of searchDirs) {
    try {
      const req = createRequire(path.join(dir, 'package.json'));
      nunjucks = req('nunjucks');
      break;
    } catch {
      // Not installed at this search root; zero-dep parser already ran.
    }
  }
  if (!nunjucks) {
    return { available: false, error: null };
  }
  try {
    const env = new nunjucks.Environment(null, { autoescape: false });
    nunjucks.compile(source, env);
    return { available: true, error: null };
  } catch (err) {
    return { available: true, error: `${label}: nunjucks.compile failed: ${err instanceof Error ? err.message : String(err)}` };
  }
}

function checkMetadataSyncLookups(node, label, errors) {
  if (typeof node === 'string' && node.startsWith('@lookup:')) {
    const body = node.slice('@lookup:'.length);
    const dot = body.indexOf('.');
    if (dot < 0) {
      errors.push(`${label}: malformed @lookup reference '${node}' (missing Entity.Field separator)`);
      return;
    }
    const criteria = body.slice(dot + 1).split('?')[0];
    for (const pair of criteria.split('&')) {
      if (!/^[^=]+=.+$/.test(pair)) {
        errors.push(
          `${label}: invalid @lookup criterion '${pair}' inside '${node}' (MetadataSync splits on '&' — avoid '&' in looked-up names or reference primaryKey UUID)`
        );
      }
    }
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) checkMetadataSyncLookups(item, label, errors);
  } else if (node && typeof node === 'object') {
    for (const val of Object.values(node)) checkMetadataSyncLookups(val, label, errors);
  }
}

function readJson(filePath, errors) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    checkMetadataSyncLookups(parsed, path.basename(filePath), errors);
    return parsed;
  } catch (err) {
    errors.push(`Invalid JSON in ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

function listDotJsonFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  return fs
    .readdirSync(dirPath)
    .filter((f) => f.startsWith('.') && f.endsWith('.json') && f !== '.mj-sync.json')
    .sort()
    .map((f) => path.join(dirPath, f));
}

function checkCleanliness(text, label, errors) {
  const emailMatches = text.match(NON_ICF_EMAIL_REGEX);
  if (emailMatches && emailMatches.length > 0) {
    errors.push(`${label}: non-ICF email detected: ${[...new Set(emailMatches)].join(', ')}`);
  }
  const secretMatches = text.match(SECRET_MARKER_REGEX);
  if (secretMatches && secretMatches.length > 0) {
    errors.push(`${label}: forbidden secret/credential marker detected: ${[...new Set(secretMatches)].join(', ')}`);
  }
  const brandingMatches = text.match(FORBIDDEN_BRANDING_REGEX);
  if (brandingMatches && brandingMatches.length > 0) {
    errors.push(`${label}: forbidden third-party branding detected: ${[...new Set(brandingMatches)].join(', ')}`);
  }
  const personalMatches = text.match(FORBIDDEN_PERSONAL_DATA_REGEX);
  if (personalMatches && personalMatches.length > 0) {
    errors.push(`${label}: forbidden hardcoded personal/proprietary data detected: ${[...new Set(personalMatches)].join(', ')}`);
  }
  const extraDenylist = buildExtraDenylistRegex();
  if (extraDenylist) {
    const extraMatches = text.match(extraDenylist);
    if (extraMatches && extraMatches.length > 0) {
      errors.push(`${label}: denylisted marker detected: ${[...new Set(extraMatches)].join(', ')}`);
    }
  }
}

function parseMaybeJsonObject(val) {
  if (val == null) return null;
  if (typeof val === 'object' && !Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim().length > 0) {
    try {
      const parsed = JSON.parse(val);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

function rectanglesOverlap(a, b) {
  const ax1 = a.PositionX;
  const ay1 = a.PositionY;
  const ax2 = ax1 + a.Width;
  const ay2 = ay1 + a.Height;
  const bx1 = b.PositionX;
  const by1 = b.PositionY;
  const bx2 = bx1 + b.Width;
  const by2 = by1 + b.Height;
  return ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1;
}

function rectangleContains(outer, inner) {
  return (
    inner.PositionX >= outer.PositionX &&
    inner.PositionY >= outer.PositionY &&
    inner.PositionX + inner.Width <= outer.PositionX + outer.Width &&
    inner.PositionY + inner.Height <= outer.PositionY + outer.Height
  );
}

function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function checkAllowedKeys(obj, allowed, ctx, errors) {
  for (const key of Object.keys(obj)) {
    if (RESERVED_OBJECT_KEYS.has(key) || !allowed.has(key)) {
      errors.push(`${ctx}: unsupported property '${key}'`);
    }
  }
}

function isValidPoint(p) {
  return isPlainObject(p) && Number.isFinite(p.X) && Number.isFinite(p.Y);
}

function isValidSize(s) {
  return isPlainObject(s) && Number.isFinite(s.Width) && s.Width > 0 && Number.isFinite(s.Height) && s.Height > 0;
}

function scanDiagramForHardcodedColors(node, pathLabel, errors, keyName = '') {
  if (typeof node === 'string') {
    const hexRegex = PROSE_COLOR_EXEMPT_KEYS.has(keyName) ? HARDCODED_HEX_LONG_REGEX : HARDCODED_HEX_ANY_REGEX;
    if (HARDCODED_CSS_COLOR_FUNC_REGEX.test(node) || hexRegex.test(node)) {
      errors.push(`${pathLabel}: hardcoded color value '${node}' is forbidden — use semantic MJ design tokens`);
    }
    if (/--mj-color-/i.test(node)) {
      errors.push(`${pathLabel}: primitive token '${node}' is forbidden — use semantic MJ design tokens`);
    }
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, idx) => scanDiagramForHardcodedColors(item, `${pathLabel}[${idx}]`, errors, keyName));
  } else if (isPlainObject(node)) {
    for (const [k, v] of Object.entries(node)) {
      scanDiagramForHardcodedColors(v, `${pathLabel}.${k}`, errors, k);
    }
  }
}

/**
 * Validates `AIAgent.TypeConfiguration.diagram` overlay compliance with §2.5.1 and §5.9:
 * - SchemaVersion 1, Direction 'TB', lowercase step/path UUID keys, lowercase group/note slugs
 * - Exact geometry mirroring against step PositionX/PositionY/Width/Height
 * - Decision diamonds ('decision') on every Decision / multi-branch step
 * - Non-overlapping shaded phase groups with semantic AccentToken names and member containment
 * - Non-overlapping callout/sticky annotations with valid structural anchors
 * - Zero hardcoded colors (hex/rgb/hsl) or primitive tokens
 */
export function validateWorkflowDiagramOverlay(row, steps, label = 'workflow') {
  const errors = [];
  const typeCfg = parseMaybeJsonObject(row?.fields?.TypeConfiguration);
  if (!typeCfg || !isPlainObject(typeCfg.diagram)) {
    errors.push(`${label}: Flow workflow must define TypeConfiguration.diagram overlay (§2.5.1)`);
    return { errors, groupCount: 0, annotationCount: 0 };
  }

  const diagram = typeCfg.diagram;
  checkAllowedKeys(diagram, DIAGRAM_TOP_LEVEL_KEYS, `${label}.diagram`, errors);
  scanDiagramForHardcodedColors(diagram, `${label}.diagram`, errors);

  if (diagram.SchemaVersion !== 1) {
    errors.push(`${label}.diagram: SchemaVersion must be integer 1 (got ${JSON.stringify(diagram.SchemaVersion)})`);
  }
  if (diagram.Direction !== 'TB') {
    errors.push(`${label}.diagram: Direction must be 'TB' for flagship vertical workflows (got ${JSON.stringify(diagram.Direction)})`);
  }

  if (diagram.Theme !== undefined) {
    if (!isPlainObject(diagram.Theme)) {
      errors.push(`${label}.diagram.Theme: must be an object`);
    } else {
      checkAllowedKeys(diagram.Theme, DIAGRAM_THEME_KEYS, `${label}.diagram.Theme`, errors);
      if (diagram.Theme.BrandKitID !== undefined && !LOWERCASE_UUID_REGEX.test(String(diagram.Theme.BrandKitID))) {
        errors.push(`${label}.diagram.Theme.BrandKitID: must be a lowercase UUID`);
      }
      if (diagram.Theme.BrandKitVersionID !== undefined && !LOWERCASE_UUID_REGEX.test(String(diagram.Theme.BrandKitVersionID))) {
        errors.push(`${label}.diagram.Theme.BrandKitVersionID: must be a lowercase UUID`);
      }
      if (diagram.Theme.Appearance !== undefined && !DIAGRAM_APPEARANCES.has(diagram.Theme.Appearance)) {
        errors.push(`${label}.diagram.Theme.Appearance: invalid value '${diagram.Theme.Appearance}'`);
      }
      if (diagram.Theme.Tokens !== undefined) {
        if (!isPlainObject(diagram.Theme.Tokens)) {
          errors.push(`${label}.diagram.Theme.Tokens: must be an object`);
        } else {
          for (const [tKey, tVal] of Object.entries(diagram.Theme.Tokens)) {
            if (typeof tVal !== 'string' || !ALLOWED_SEMANTIC_THEME_TOKENS.has(tVal)) {
              errors.push(
                `${label}.diagram.Theme.Tokens.${tKey}: token '${tVal}' must be an allowlisted semantic MJ design token`
              );
            }
          }
        }
      }
    }
  }

  // Index real steps and paths by lowercase UUID
  const stepByLowerId = new Map();
  const outgoingCountByLowerId = new Map();
  const pathByLowerId = new Map();
  const stepBoxes = [];
  for (const step of steps) {
    const rawId = String(step?.primaryKey?.ID ?? '');
    if (!UUID_REGEX.test(rawId)) continue;
    const lowerId = rawId.toLowerCase();
    stepByLowerId.set(lowerId, step);
    const paths = step?.relatedEntities?.['MJ: AI Agent Step Paths'] ?? [];
    outgoingCountByLowerId.set(lowerId, paths.length);
    for (const p of paths) {
      const pid = String(p?.primaryKey?.ID ?? '');
      if (UUID_REGEX.test(pid)) pathByLowerId.set(pid.toLowerCase(), p);
    }
    const sf = step?.fields ?? {};
    if (
      Number.isFinite(sf.PositionX) &&
      Number.isFinite(sf.PositionY) &&
      Number.isFinite(sf.Width) &&
      Number.isFinite(sf.Height)
    ) {
      stepBoxes.push({
        id: lowerId,
        name: sf.Name ?? lowerId,
        PositionX: sf.PositionX,
        PositionY: sf.PositionY,
        Width: sf.Width,
        Height: sf.Height,
      });
    }
  }

  // Validate GroupsByID (shaded phase zones — §5.9 requires >= 3 shaded phases)
  const groupsMap = diagram.GroupsByID;
  const groupBoxes = new Map();
  if (!isPlainObject(groupsMap)) {
    errors.push(`${label}.diagram.GroupsByID: must define at least ${MIN_DIAGRAM_GROUPS} shaded stage/phase zone boxes (§5.9)`);
  } else {
    const groupEntries = Object.entries(groupsMap);
    if (groupEntries.length < MIN_DIAGRAM_GROUPS) {
      errors.push(`${label}.diagram.GroupsByID: must define at least ${MIN_DIAGRAM_GROUPS} shaded stage/phase zone boxes (§5.9)`);
    }
    for (const [gKey, grp] of groupEntries) {
      if (RESERVED_OBJECT_KEYS.has(gKey) || !LOWERCASE_SLUG_REGEX.test(gKey)) {
        errors.push(`${label}.diagram.GroupsByID: group key '${gKey}' must be a lowercase slug`);
        continue;
      }
      if (!isPlainObject(grp)) {
        errors.push(`${label}.diagram.GroupsByID.${gKey}: must be an object`);
        continue;
      }
      checkAllowedKeys(grp, DIAGRAM_GROUP_KEYS, `${label}.diagram.GroupsByID.${gKey}`, errors);
      if (grp.ID !== gKey) {
        errors.push(`${label}.diagram.GroupsByID.${gKey}: ID '${grp.ID}' must equal map key '${gKey}'`);
      }
      if (!DIAGRAM_GROUP_KINDS.has(grp.Kind)) {
        errors.push(`${label}.diagram.GroupsByID.${gKey}: Kind must be 'group' or 'swimlane'`);
      }
      if (typeof grp.Label !== 'string' || grp.Label.trim().length === 0) {
        errors.push(`${label}.diagram.GroupsByID.${gKey}: Label must be a non-empty string`);
      }
      if (!isValidPoint(grp.Position) || !isValidSize(grp.Size)) {
        errors.push(`${label}.diagram.GroupsByID.${gKey}: Position and positive Size are required`);
      } else {
        groupBoxes.set(gKey, {
          id: gKey,
          parentId: grp.ParentGroupID ?? null,
          PositionX: grp.Position.X,
          PositionY: grp.Position.Y,
          Width: grp.Size.Width,
          Height: grp.Size.Height,
        });
      }
      if (typeof grp.AccentToken !== 'string' || !ALLOWED_SEMANTIC_ACCENT_TOKENS.has(grp.AccentToken)) {
        errors.push(
          `${label}.diagram.GroupsByID.${gKey}: AccentToken '${grp.AccentToken}' must be an allowlisted semantic MJ design token (e.g. '--mj-status-info')`
        );
      }
      if (grp.Orientation !== undefined && grp.Orientation !== 'vertical' && grp.Orientation !== 'horizontal') {
        errors.push(`${label}.diagram.GroupsByID.${gKey}: invalid Orientation '${grp.Orientation}'`);
      }
      if (grp.ParentGroupID !== undefined && grp.ParentGroupID !== null) {
        if (!Object.hasOwn(groupsMap, grp.ParentGroupID) || grp.ParentGroupID === gKey) {
          errors.push(`${label}.diagram.GroupsByID.${gKey}: invalid ParentGroupID '${grp.ParentGroupID}'`);
        }
      }
    }

    // Check group parent cycles & sibling group overlaps
    for (const [gKey] of groupEntries) {
      const seen = new Set([gKey]);
      let cur = groupsMap[gKey]?.ParentGroupID;
      while (cur) {
        if (seen.has(cur)) {
          errors.push(`${label}.diagram.GroupsByID.${gKey}: cyclic ParentGroupID hierarchy`);
          break;
        }
        seen.add(cur);
        cur = groupsMap[cur]?.ParentGroupID;
      }
    }
    const groupBoxList = [...groupBoxes.values()];
    for (let i = 0; i < groupBoxList.length; i++) {
      for (let j = i + 1; j < groupBoxList.length; j++) {
        if (groupBoxList[i].parentId === groupBoxList[j].parentId && rectanglesOverlap(groupBoxList[i], groupBoxList[j])) {
          errors.push(
            `${label}.diagram.GroupsByID: overlapping sibling phase groups '${groupBoxList[i].id}' and '${groupBoxList[j].id}'`
          );
        }
      }
    }
  }

  // Validate NodesByStepID
  const nodesMap = diagram.NodesByStepID;
  if (!isPlainObject(nodesMap)) {
    errors.push(`${label}.diagram.NodesByStepID: must be an object keyed by lowercase step UUID`);
  } else {
    for (const [nKey, node] of Object.entries(nodesMap)) {
      if (!LOWERCASE_UUID_REGEX.test(nKey)) {
        errors.push(`${label}.diagram.NodesByStepID: key '${nKey}' must be a lowercase UUID (§2.5.1)`);
        continue;
      }
      const step = stepByLowerId.get(nKey);
      if (!step) {
        errors.push(`${label}.diagram.NodesByStepID: key '${nKey}' does not match any step on this workflow`);
        continue;
      }
      if (!isPlainObject(node)) {
        errors.push(`${label}.diagram.NodesByStepID.${nKey}: must be an object`);
        continue;
      }
      checkAllowedKeys(node, DIAGRAM_NODE_KEYS, `${label}.diagram.NodesByStepID.${nKey}`, errors);
      if (!isValidPoint(node.Position) || !isValidSize(node.Size)) {
        errors.push(`${label}.diagram.NodesByStepID.${nKey}: Position and positive Size are required`);
      } else {
        const sf = step.fields ?? {};
        if (
          node.Position.X !== sf.PositionX ||
          node.Position.Y !== sf.PositionY ||
          node.Size.Width !== sf.Width ||
          node.Size.Height !== sf.Height
        ) {
          errors.push(
            `${label}.diagram.NodesByStepID.${nKey} (${sf.Name}): overlay geometry must mirror step PositionX/PositionY/Width/Height`
          );
        }
      }
      if (!DIAGRAM_SHAPES.has(node.Shape)) {
        errors.push(`${label}.diagram.NodesByStepID.${nKey}: invalid Shape '${node.Shape}'`);
      } else {
        const isBranching = step.fields?.StepType === 'Decision' || (outgoingCountByLowerId.get(nKey) ?? 0) >= 2;
        if (isBranching && node.Shape !== 'decision') {
          errors.push(
            `${label}.diagram.NodesByStepID.${nKey} (${step.fields?.Name}): branching step must use Shape 'decision' (got '${node.Shape}')`
          );
        } else if (!isBranching && node.Shape === 'decision') {
          errors.push(
            `${label}.diagram.NodesByStepID.${nKey} (${step.fields?.Name}): non-branching ${step.fields?.StepType} step must not use Shape 'decision'`
          );
        }
      }
      if (typeof node.GroupID !== 'string' || !groupBoxes.has(node.GroupID)) {
        errors.push(`${label}.diagram.NodesByStepID.${nKey}: GroupID '${node.GroupID}' must reference a group in GroupsByID`);
      } else if (isValidPoint(node.Position) && isValidSize(node.Size)) {
        const gBox = groupBoxes.get(node.GroupID);
        const nBox = {
          PositionX: node.Position.X,
          PositionY: node.Position.Y,
          Width: node.Size.Width,
          Height: node.Size.Height,
        };
        if (!rectangleContains(gBox, nBox)) {
          errors.push(
            `${label}.diagram.NodesByStepID.${nKey} (${step.fields?.Name}): node bounds extend outside phase group '${node.GroupID}'`
          );
        }
      }
      if (node.AccentToken !== undefined && (typeof node.AccentToken !== 'string' || !ALLOWED_SEMANTIC_ACCENT_TOKENS.has(node.AccentToken))) {
        errors.push(
          `${label}.diagram.NodesByStepID.${nKey}: AccentToken '${node.AccentToken}' must be an allowlisted semantic MJ design token`
        );
      }
      if (node.Collapsed !== undefined && typeof node.Collapsed !== 'boolean') {
        errors.push(`${label}.diagram.NodesByStepID.${nKey}: Collapsed must be boolean`);
      }
    }

    for (const [lowerStepId, step] of stepByLowerId.entries()) {
      if (!Object.hasOwn(nodesMap, lowerStepId)) {
        errors.push(`${label}.diagram.NodesByStepID: missing visual entry for step '${step.fields?.Name}' (${lowerStepId})`);
      }
    }
  }

  // Validate EdgesByPathID
  const edgesMap = diagram.EdgesByPathID;
  if (!isPlainObject(edgesMap)) {
    errors.push(`${label}.diagram.EdgesByPathID: must be an object keyed by lowercase path UUID`);
  } else {
    for (const [eKey, edge] of Object.entries(edgesMap)) {
      if (!LOWERCASE_UUID_REGEX.test(eKey)) {
        errors.push(`${label}.diagram.EdgesByPathID: key '${eKey}' must be a lowercase UUID (§2.5.1)`);
        continue;
      }
      if (!pathByLowerId.has(eKey)) {
        errors.push(`${label}.diagram.EdgesByPathID: key '${eKey}' does not match any path on this workflow`);
        continue;
      }
      if (!isPlainObject(edge)) {
        errors.push(`${label}.diagram.EdgesByPathID.${eKey}: must be an object`);
        continue;
      }
      checkAllowedKeys(edge, DIAGRAM_EDGE_KEYS, `${label}.diagram.EdgesByPathID.${eKey}`, errors);
      if (edge.Routing !== undefined && !DIAGRAM_ROUTINGS.has(edge.Routing)) {
        errors.push(`${label}.diagram.EdgesByPathID.${eKey}: invalid Routing '${edge.Routing}'`);
      }
      if (edge.LabelPlacement !== undefined && !DIAGRAM_LABEL_PLACEMENTS.has(edge.LabelPlacement)) {
        errors.push(`${label}.diagram.EdgesByPathID.${eKey}: invalid LabelPlacement '${edge.LabelPlacement}'`);
      }
      if (edge.Waypoints !== undefined) {
        if (!Array.isArray(edge.Waypoints) || !edge.Waypoints.every(isValidPoint)) {
          errors.push(`${label}.diagram.EdgesByPathID.${eKey}: Waypoints must be an array of finite {X, Y} points`);
        }
      }
    }
    for (const lowerPathId of pathByLowerId.keys()) {
      if (!Object.hasOwn(edgesMap, lowerPathId)) {
        errors.push(`${label}.diagram.EdgesByPathID: missing visual entry for path '${lowerPathId}'`);
      }
    }
  }

  // Validate AnnotationsByID (callout/sticky notes — §5.9 requires >= 2 readable notes)
  const annotationsMap = diagram.AnnotationsByID;
  const annotationBoxes = [];
  if (!isPlainObject(annotationsMap)) {
    errors.push(
      `${label}.diagram.AnnotationsByID: must define at least ${MIN_DIAGRAM_ANNOTATIONS} callout or sticky annotation notes (§5.9)`
    );
  } else {
    const annotationEntries = Object.entries(annotationsMap);
    if (annotationEntries.length < MIN_DIAGRAM_ANNOTATIONS) {
      errors.push(
        `${label}.diagram.AnnotationsByID: must define at least ${MIN_DIAGRAM_ANNOTATIONS} callout or sticky annotation notes (§5.9)`
      );
    }
    let calloutOrStickyCount = 0;
    for (const [aKey, ann] of annotationEntries) {
      if (RESERVED_OBJECT_KEYS.has(aKey) || !LOWERCASE_SLUG_REGEX.test(aKey)) {
        errors.push(`${label}.diagram.AnnotationsByID: annotation key '${aKey}' must be a lowercase slug`);
        continue;
      }
      if (!isPlainObject(ann)) {
        errors.push(`${label}.diagram.AnnotationsByID.${aKey}: must be an object`);
        continue;
      }
      checkAllowedKeys(ann, DIAGRAM_ANNOTATION_KEYS, `${label}.diagram.AnnotationsByID.${aKey}`, errors);
      if (ann.ID !== aKey) {
        errors.push(`${label}.diagram.AnnotationsByID.${aKey}: ID '${ann.ID}' must equal map key '${aKey}'`);
      }
      if (!DIAGRAM_ANNOTATION_KINDS.has(ann.Kind)) {
        errors.push(`${label}.diagram.AnnotationsByID.${aKey}: invalid Kind '${ann.Kind}'`);
      } else if (ann.Kind === 'callout' || ann.Kind === 'sticky') {
        calloutOrStickyCount++;
      }
      if (typeof ann.Text !== 'string' || ann.Text.trim().length === 0) {
        errors.push(`${label}.diagram.AnnotationsByID.${aKey}: Text must be a non-empty string`);
      }
      if (!isValidPoint(ann.Position) || !isValidSize(ann.Size)) {
        errors.push(`${label}.diagram.AnnotationsByID.${aKey}: Position and positive Size are required`);
      } else {
        annotationBoxes.push({
          id: aKey,
          PositionX: ann.Position.X,
          PositionY: ann.Position.Y,
          Width: ann.Size.Width,
          Height: ann.Size.Height,
        });
      }
      if (ann.Anchor !== undefined) {
        if (!isPlainObject(ann.Anchor) || ann.Anchor.PageID !== 'flow') {
          errors.push(`${label}.diagram.AnnotationsByID.${aKey}.Anchor: must specify PageID 'flow'`);
        } else if (ann.Anchor.Kind === 'canvas') {
          if (!isValidPoint(ann.Anchor.Point)) {
            errors.push(`${label}.diagram.AnnotationsByID.${aKey}.Anchor: canvas anchor requires finite Point`);
          }
        } else {
          const eid = String(ann.Anchor.ElementID ?? '');
          const validRef =
            (ann.Anchor.Kind === 'node' && LOWERCASE_UUID_REGEX.test(eid) && stepByLowerId.has(eid)) ||
            (ann.Anchor.Kind === 'edge' && LOWERCASE_UUID_REGEX.test(eid) && pathByLowerId.has(eid)) ||
            (ann.Anchor.Kind === 'group' && groupBoxes.has(eid)) ||
            (ann.Anchor.Kind === 'annotation' && Object.hasOwn(annotationsMap, eid) && eid !== aKey);
          if (!validRef) {
            errors.push(
              `${label}.diagram.AnnotationsByID.${aKey}.Anchor: unresolved ${ann.Anchor.Kind} ElementID '${eid}'`
            );
          }
        }
      }
    }

    if (annotationEntries.length >= MIN_DIAGRAM_ANNOTATIONS && calloutOrStickyCount < MIN_DIAGRAM_ANNOTATIONS) {
      errors.push(
        `${label}.diagram.AnnotationsByID: must include at least ${MIN_DIAGRAM_ANNOTATIONS} 'callout' or 'sticky' notes (§5.9)`
      );
    }

    // Ensure annotations do not collide with step cards, phase groups, or each other
    for (let i = 0; i < annotationBoxes.length; i++) {
      const aBox = annotationBoxes[i];
      for (let j = i + 1; j < annotationBoxes.length; j++) {
        if (rectanglesOverlap(aBox, annotationBoxes[j])) {
          errors.push(
            `${label}.diagram.AnnotationsByID: overlapping annotations '${aBox.id}' and '${annotationBoxes[j].id}'`
          );
        }
      }
      for (const sBox of stepBoxes) {
        if (rectanglesOverlap(aBox, sBox)) {
          errors.push(
            `${label}.diagram.AnnotationsByID: annotation '${aBox.id}' overlaps step card '${sBox.name}'`
          );
        }
      }
      for (const gBox of groupBoxes.values()) {
        if (rectanglesOverlap(aBox, gBox)) {
          errors.push(
            `${label}.diagram.AnnotationsByID: annotation '${aBox.id}' overlaps phase group '${gBox.id}'`
          );
        }
      }
    }
  }

  return {
    errors,
    groupCount: isPlainObject(groupsMap) ? Object.keys(groupsMap).length : 0,
    annotationCount: isPlainObject(annotationsMap) ? Object.keys(annotationsMap).length : 0,
  };
}

function isAllowedVarToken(val) {
  if (typeof val !== 'string') return false;
  const m = VAR_TOKEN_REGEX.exec(val.trim());
  return Boolean(m && ALLOWED_SEMANTIC_THEME_TOKENS.has(m[1]));
}

function validateDiagramCardRef(card, ctx, errors) {
  if (!isPlainObject(card)) {
    errors.push(`${ctx}: Card must be an object`);
    return;
  }
  if (card.Kind === 'EntityView') {
    if (!UUID_REGEX.test(String(card.ViewID ?? ''))) errors.push(`${ctx}: EntityView Card requires valid UUID ViewID`);
    if (typeof card.EntityName !== 'string' || !card.EntityName.trim()) errors.push(`${ctx}: EntityView Card requires EntityName`);
    if (!LIBRARY_DIAGRAM_CARD_DISPLAYS.has(card.Display)) errors.push(`${ctx}: invalid EntityView Card Display '${card.Display}'`);
  } else if (card.Kind === 'SavedQuery') {
    if (!UUID_REGEX.test(String(card.QueryID ?? ''))) errors.push(`${ctx}: SavedQuery Card requires valid UUID QueryID`);
    if (!LIBRARY_DIAGRAM_CARD_DISPLAYS.has(card.Display)) errors.push(`${ctx}: invalid SavedQuery Card Display '${card.Display}'`);
  } else if (card.Kind === 'Artifact') {
    if (!UUID_REGEX.test(String(card.ArtifactID ?? ''))) errors.push(`${ctx}: Artifact Card requires valid UUID ArtifactID`);
    if (card.VersionID !== undefined && !UUID_REGEX.test(String(card.VersionID))) {
      errors.push(`${ctx}: Artifact Card VersionID must be a valid UUID`);
    }
    if (card.Display !== 'link' && card.Display !== 'preview') {
      errors.push(`${ctx}: invalid Artifact Card Display '${card.Display}'`);
    }
  } else if (card.Kind === 'LiveEntityRecord') {
    if (typeof card.EntityName !== 'string' || !card.EntityName.trim()) errors.push(`${ctx}: LiveEntityRecord Card requires EntityName`);
  } else {
    errors.push(`${ctx}: unsupported Card.Kind '${card.Kind}'`);
  }
}

/**
 * Validates a SchemaVersion 2 native `DiagramDocument` (§2.3) stored in `metadata/artifacts/diagrams/*.json`.
 */
export function validateLibraryDiagramDocument(doc, label = 'diagram') {
  const errors = [];
  if (!isPlainObject(doc)) {
    return { errors: [`${label}: DiagramDocument must be a JSON object`], nodeCount: 0, edgeCount: 0, groupCount: 0, annotationCount: 0 };
  }

  scanDiagramForHardcodedColors(doc, label, errors);

  if (doc.SchemaVersion !== 2) {
    errors.push(`${label}: SchemaVersion must be integer 2 (got ${JSON.stringify(doc.SchemaVersion)})`);
  }
  const isLiveOrErdSchemaDoc =
    doc.Preset === 'erd' ||
    Boolean(doc.LiveBindings || doc.LiveDataBindings || doc.ErdSchema || (Array.isArray(doc.Nodes) && doc.Nodes.some((n) => isPlainObject(n) && (n.LiveBinding || n.DataBinding || n.Card?.Kind === 'LiveEntityRecord'))));
  if (!LOWERCASE_UUID_REGEX.test(String(doc.ID ?? '')) && !(isLiveOrErdSchemaDoc && typeof doc.ID === 'string' && /^[a-z0-9][a-z0-9_-]*$/.test(doc.ID))) {
    errors.push(`${label}: ID '${doc.ID}' must be a lowercase UUID`);
  }
  if (typeof doc.Title !== 'string' || !doc.Title.trim()) {
    errors.push(`${label}: Title must be a non-empty string`);
  }
  if (typeof doc.Description !== 'string' || !doc.Description.trim()) {
    errors.push(`${label}: Description must be a non-empty string`);
  }
  if (!LIBRARY_DIAGRAM_DIRECTIONS.has(doc.Direction)) {
    errors.push(`${label}: Direction must be 'vertical' or 'horizontal' (got ${JSON.stringify(doc.Direction)})`);
  }
  if (doc.DefaultRouting !== undefined ? !DIAGRAM_ROUTINGS.has(doc.DefaultRouting) : !isLiveOrErdSchemaDoc) {
    errors.push(`${label}: DefaultRouting must be orthogonal/curved/straight (got ${JSON.stringify(doc.DefaultRouting)})`);
  }
  if (doc.GridSize !== undefined && (!Number.isFinite(doc.GridSize) || doc.GridSize <= 0)) {
    errors.push(`${label}: GridSize must be a positive finite number`);
  }
  if (doc.Preset !== undefined && !LIBRARY_DIAGRAM_PRESETS.has(doc.Preset)) {
    errors.push(`${label}: invalid Preset '${doc.Preset}'`);
  }

  if (doc.Theme !== undefined) {
    if (!isPlainObject(doc.Theme)) {
      errors.push(`${label}.Theme: must be an object`);
    } else {
      if (!DIAGRAM_APPEARANCES.has(doc.Theme.Appearance)) {
        errors.push(`${label}.Theme.Appearance: must be 'system', 'light', or 'dark'`);
      }
      if (doc.Theme.BrandKitID !== undefined && !LOWERCASE_UUID_REGEX.test(String(doc.Theme.BrandKitID))) {
        errors.push(`${label}.Theme.BrandKitID: must be a lowercase UUID`);
      }
      if (doc.Theme.BrandKitVersionID !== undefined && !LOWERCASE_UUID_REGEX.test(String(doc.Theme.BrandKitVersionID))) {
        errors.push(`${label}.Theme.BrandKitVersionID: must be a lowercase UUID`);
      }
    }
  }

  const allElementIds = new Set();
  const registerElId = (idVal, ctx) => {
    if (typeof idVal !== 'string' || !idVal.trim() || RESERVED_OBJECT_KEYS.has(idVal.trim())) {
      errors.push(`${ctx}: invalid or missing ID`);
      return null;
    }
    const key = idVal.trim();
    if (allElementIds.has(key)) {
      errors.push(`${ctx}: duplicate element ID '${key}'`);
    } else {
      allElementIds.add(key);
    }
    return key;
  };

  // Pages
  const pageIds = new Set();
  if (!Array.isArray(doc.Pages) || doc.Pages.length === 0) {
    errors.push(`${label}.Pages: must declare at least 1 DiagramPage`);
  } else {
    doc.Pages.forEach((pg, i) => {
      const ctx = `${label}.Pages[${i}]`;
      if (!isPlainObject(pg)) {
        errors.push(`${ctx}: must be an object`);
        return;
      }
      const pid = registerElId(pg.ID, ctx);
      if (pid) pageIds.add(pid);
      if (typeof pg.Name !== 'string' || !pg.Name.trim()) errors.push(`${ctx}: Name is required`);
      if (!Number.isFinite(pg.Order)) errors.push(`${ctx}: Order must be finite`);
      if (pg.Size !== undefined && !isValidSize(pg.Size)) errors.push(`${ctx}: invalid Size`);
      if (pg.BackgroundToken !== undefined && !ALLOWED_SEMANTIC_THEME_TOKENS.has(pg.BackgroundToken)) {
        errors.push(`${ctx}: BackgroundToken '${pg.BackgroundToken}' must be an allowlisted semantic MJ design token`);
      }
    });
  }

  // Layers
  const layerToPage = new Map();
  const pagesWithLayers = new Set();
  if (!Array.isArray(doc.Layers) || doc.Layers.length === 0) {
    errors.push(`${label}.Layers: must declare at least 1 DiagramLayer`);
  } else {
    doc.Layers.forEach((ly, i) => {
      const ctx = `${label}.Layers[${i}]`;
      if (!isPlainObject(ly)) {
        errors.push(`${ctx}: must be an object`);
        return;
      }
      const lid = registerElId(ly.ID, ctx);
      if (!pageIds.has(ly.PageID)) {
        errors.push(`${ctx}: PageID '${ly.PageID}' does not exist in Pages`);
      } else if (lid) {
        layerToPage.set(lid, ly.PageID);
        pagesWithLayers.add(ly.PageID);
      }
      if (typeof ly.Name !== 'string' || !ly.Name.trim()) errors.push(`${ctx}: Name is required`);
      if (!Number.isFinite(ly.Order)) errors.push(`${ctx}: Order must be finite`);
      if (typeof ly.Visible !== 'boolean' || typeof ly.Locked !== 'boolean') {
        errors.push(`${ctx}: Visible and Locked must be booleans`);
      }
    });
    for (const pid of pageIds) {
      if (!pagesWithLayers.has(pid)) errors.push(`${label}.Layers: page '${pid}' has no layers`);
    }
  }

  const checkPlacement = (item, ctx) => {
    if (!pageIds.has(item.PageID)) {
      errors.push(`${ctx}: invalid PageID '${item.PageID}'`);
    } else if (layerToPage.get(item.LayerID) !== item.PageID) {
      errors.push(`${ctx}: LayerID '${item.LayerID}' does not belong to PageID '${item.PageID}'`);
    }
  };

  // Groups
  const groupMap = new Map();
  const groupBoxes = [];
  if (!Array.isArray(doc.Groups)) {
    errors.push(`${label}.Groups: must be an array`);
  } else {
    doc.Groups.forEach((grp, i) => {
      const ctx = `${label}.Groups[${i}]`;
      if (!isPlainObject(grp)) {
        errors.push(`${ctx}: must be an object`);
        return;
      }
      const gid = registerElId(grp.ID, ctx);
      checkPlacement(grp, ctx);
      if (!DIAGRAM_GROUP_KINDS.has(grp.Kind)) errors.push(`${ctx}: Kind must be 'group' or 'swimlane'`);
      if (typeof grp.Label !== 'string' || !grp.Label.trim()) errors.push(`${ctx}: Label is required`);
      if (!isValidPoint(grp.Position) || !isValidSize(grp.Size)) {
        errors.push(`${ctx}: Position and positive Size are required`);
      } else if (gid) {
        const box = {
          id: gid,
          pageId: grp.PageID,
          layerId: grp.LayerID,
          parentId: grp.ParentGroupID ?? null,
          PositionX: grp.Position.X,
          PositionY: grp.Position.Y,
          Width: grp.Size.Width,
          Height: grp.Size.Height,
        };
        groupMap.set(gid, box);
        groupBoxes.push(box);
      }
      if (grp.AccentColor !== undefined && !isAllowedVarToken(grp.AccentColor)) {
        errors.push(`${ctx}: AccentColor '${grp.AccentColor}' must use var(--mj-...) semantic token`);
      }
    });
    for (let i = 0; i < groupBoxes.length; i++) {
      for (let j = i + 1; j < groupBoxes.length; j++) {
        if (
          !isLiveOrErdSchemaDoc &&
          groupBoxes[i].pageId === groupBoxes[j].pageId &&
          groupBoxes[i].parentId === groupBoxes[j].parentId &&
          rectanglesOverlap(groupBoxes[i], groupBoxes[j])
        ) {
          errors.push(`${label}.Groups: overlapping sibling groups '${groupBoxes[i].id}' and '${groupBoxes[j].id}'`);
        }
      }
    }
  }

  // Nodes
  const nodeMap = new Map();
  const nodePorts = new Map();
  const nodeBoxes = [];
  if (!Array.isArray(doc.Nodes) || doc.Nodes.length === 0) {
    errors.push(`${label}.Nodes: must contain at least 1 DiagramNode`);
  } else {
    doc.Nodes.forEach((nd, i) => {
      const ctx = `${label}.Nodes[${i}]`;
      if (!isPlainObject(nd)) {
        errors.push(`${ctx}: must be an object`);
        return;
      }
      const nid = registerElId(nd.ID, ctx);
      checkPlacement(nd, ctx);
      if (!LIBRARY_DIAGRAM_SHAPES.has(nd.Kind)) errors.push(`${ctx}: invalid Kind '${nd.Kind}'`);
      if (typeof nd.Label !== 'string' || !nd.Label.trim()) errors.push(`${ctx}: Label is required`);
      if (!isValidPoint(nd.Position) || !isValidSize(nd.Size)) {
        errors.push(`${ctx}: Position and positive Size are required`);
      } else if (nid) {
        const box = {
          id: nid,
          label: nd.Label,
          pageId: nd.PageID,
          layerId: nd.LayerID,
          PositionX: nd.Position.X,
          PositionY: nd.Position.Y,
          Width: nd.Size.Width,
          Height: nd.Size.Height,
        };
        nodeMap.set(nid, box);
        nodeBoxes.push(box);
        if (nd.GroupID) {
          const gBox = groupMap.get(nd.GroupID);
          if (!gBox) {
            errors.push(`${ctx}: GroupID '${nd.GroupID}' does not exist in Groups`);
          } else {
            if (gBox.layerId !== nd.LayerID) {
              errors.push(`${ctx}: node LayerID '${nd.LayerID}' must match parent Group '${nd.GroupID}' LayerID '${gBox.layerId}'`);
            }
            if (!rectangleContains(gBox, box)) {
              errors.push(`${ctx}: node '${nd.Label}' extends outside Group '${nd.GroupID}'`);
            }
          }
        }
      }
      if (nd.AccentColor !== undefined && !isAllowedVarToken(nd.AccentColor)) {
        errors.push(`${ctx}: AccentColor '${nd.AccentColor}' must use var(--mj-...) semantic token`);
      }
      if (!Array.isArray(nd.Ports)) {
        errors.push(`${ctx}: Ports must be an array`);
      } else {
        const pSet = new Set();
        nd.Ports.forEach((pt, pi) => {
          const pCtx = `${ctx}.Ports[${pi}]`;
          if (!isPlainObject(pt) || typeof pt.ID !== 'string' || !pt.ID.trim()) {
            errors.push(`${pCtx}: invalid port ID`);
          } else if (pSet.has(pt.ID)) {
            errors.push(`${pCtx}: duplicate port ID '${pt.ID}'`);
          } else {
            pSet.add(pt.ID);
          }
          if (!LIBRARY_DIAGRAM_SIDES.has(pt?.Side)) errors.push(`${pCtx}: invalid Side '${pt?.Side}'`);
        });
        if (nid) nodePorts.set(nid, pSet);
      }
      if (nd.Kind === 'card' && !nd.Card && !isLiveOrErdSchemaDoc) {
        errors.push(`${ctx}: node with Kind 'card' requires Card descriptor`);
      }
      if (nd.Card !== undefined) {
        validateDiagramCardRef(nd.Card, `${ctx}.Card`, errors);
      }
    });

    for (let i = 0; i < nodeBoxes.length; i++) {
      for (let j = i + 1; j < nodeBoxes.length; j++) {
        if (nodeBoxes[i].pageId === nodeBoxes[j].pageId && rectanglesOverlap(nodeBoxes[i], nodeBoxes[j])) {
          errors.push(`${label}.Nodes: overlapping nodes '${nodeBoxes[i].label}' and '${nodeBoxes[j].label}'`);
        }
      }
    }
  }

  // Edges
  const edgeIds = new Set();
  if (!Array.isArray(doc.Edges) || doc.Edges.length === 0) {
    errors.push(`${label}.Edges: must contain at least 1 DiagramEdge`);
  } else {
    doc.Edges.forEach((ed, i) => {
      const ctx = `${label}.Edges[${i}]`;
      if (!isPlainObject(ed)) {
        errors.push(`${ctx}: must be an object`);
        return;
      }
      const eid = registerElId(ed.ID, ctx);
      if (eid) edgeIds.add(eid);
      checkPlacement(ed, ctx);
      const src = nodeMap.get(ed.SourceNodeID);
      const tgt = nodeMap.get(ed.TargetNodeID);
      if (!src) errors.push(`${ctx}: dangling SourceNodeID '${ed.SourceNodeID}'`);
      if (!tgt) errors.push(`${ctx}: dangling TargetNodeID '${ed.TargetNodeID}'`);
      if (src && tgt) {
        if (src.id === tgt.id) errors.push(`${ctx}: self-loop edge is forbidden`);
        if (src.pageId !== ed.PageID || tgt.pageId !== ed.PageID) {
          errors.push(`${ctx}: cross-page edge endpoints are forbidden`);
        }
      }
      if (ed.SourcePortID && !nodePorts.get(ed.SourceNodeID)?.has(ed.SourcePortID)) {
        errors.push(`${ctx}: SourcePortID '${ed.SourcePortID}' not found on node '${ed.SourceNodeID}'`);
      }
      if (ed.TargetPortID && !nodePorts.get(ed.TargetNodeID)?.has(ed.TargetPortID)) {
        errors.push(`${ctx}: TargetPortID '${ed.TargetPortID}' not found on node '${ed.TargetNodeID}'`);
      }
      if (ed.Routing !== undefined && !DIAGRAM_ROUTINGS.has(ed.Routing)) {
        errors.push(`${ctx}: invalid Routing '${ed.Routing}'`);
      }
      if (ed.LineStyle !== undefined && !LIBRARY_DIAGRAM_LINE_STYLES.has(ed.LineStyle)) {
        errors.push(`${ctx}: invalid LineStyle '${ed.LineStyle}'`);
      }
      if (ed.Color !== undefined && !isAllowedVarToken(ed.Color)) {
        errors.push(`${ctx}: Color '${ed.Color}' must use var(--mj-...) semantic token`);
      }
      if (ed.SourceCardinality !== undefined && !LIBRARY_DIAGRAM_CARDINALITIES.has(ed.SourceCardinality)) {
        errors.push(`${ctx}: invalid SourceCardinality '${ed.SourceCardinality}'`);
      }
      if (ed.TargetCardinality !== undefined && !LIBRARY_DIAGRAM_CARDINALITIES.has(ed.TargetCardinality)) {
        errors.push(`${ctx}: invalid TargetCardinality '${ed.TargetCardinality}'`);
      }
      if (ed.Waypoints !== undefined) {
        if (!Array.isArray(ed.Waypoints) || ed.Waypoints.some((wp) => !isValidPoint(wp))) {
          errors.push(`${ctx}: Waypoints must be an array of finite {X, Y} points`);
        }
      }
      if (typeof ed.Label !== 'string' || !ed.Label.trim()) {
        errors.push(`${ctx}: edge requires crisp 2–5 word Label`);
      } else {
        const trimmed = ed.Label.trim();
        const tokens = trimmed.split(/\s+/);
        const wordCount = tokens.filter((t) => /[A-Za-z0-9]/.test(t)).length;
        if (wordCount < LIBRARY_DIAGRAM_MIN_EDGE_WORDS && doc.Preset !== 'erd') {
          errors.push(`${ctx}: edge Label '${trimmed}' must contain at least ${LIBRARY_DIAGRAM_MIN_EDGE_WORDS} words`);
        } else if (trimmed.length > LIBRARY_DIAGRAM_MAX_EDGE_LENGTH || tokens.length > LIBRARY_DIAGRAM_MAX_EDGE_WORDS) {
          errors.push(
            `${ctx}: edge Label '${trimmed}' exceeds ${LIBRARY_DIAGRAM_MAX_EDGE_LENGTH} chars / ${LIBRARY_DIAGRAM_MAX_EDGE_WORDS} words`
          );
        }
      }
    });
  }

  // Annotations
  const annIds = new Set();
  const annBoxes = [];
  if (doc.Annotations !== undefined) {
    if (!Array.isArray(doc.Annotations)) {
      errors.push(`${label}.Annotations: must be an array`);
    } else {
      doc.Annotations.forEach((ann, i) => {
        const ctx = `${label}.Annotations[${i}]`;
        if (!isPlainObject(ann)) {
          errors.push(`${ctx}: must be an object`);
          return;
        }
        const aid = registerElId(ann.ID, ctx);
        if (aid) annIds.add(aid);
        checkPlacement(ann, ctx);
        if (!DIAGRAM_ANNOTATION_KINDS.has(ann.Kind)) errors.push(`${ctx}: invalid Kind '${ann.Kind}'`);
        if (typeof ann.Text !== 'string' || !ann.Text.trim()) errors.push(`${ctx}: Text is required`);
        if (ann.Tone !== undefined && !LIBRARY_DIAGRAM_TONES.has(ann.Tone)) {
          errors.push(`${ctx}: invalid Tone '${ann.Tone}'`);
        }
        if (!isValidPoint(ann.Position) || !isValidSize(ann.Size)) {
          errors.push(`${ctx}: Position and positive Size are required`);
        } else if (aid) {
          annBoxes.push({
            id: aid,
            pageId: ann.PageID,
            PositionX: ann.Position.X,
            PositionY: ann.Position.Y,
            Width: ann.Size.Width,
            Height: ann.Size.Height,
          });
        }
        if (ann.Card !== undefined) {
          if (ann.Kind !== 'callout') errors.push(`${ctx}: only 'callout' annotations may attach a Card`);
          validateDiagramCardRef(ann.Card, `${ctx}.Card`, errors);
        }
      });

      // Validate anchors after collecting all annotation IDs
      doc.Annotations.forEach((ann, i) => {
        const ctx = `${label}.Annotations[${i}].Anchor`;
        const ref = ann?.Anchor;
        if (!ref) return;
        if (!isPlainObject(ref) || ref.PageID !== ann.PageID) {
          errors.push(`${ctx}: Anchor must specify matching PageID '${ann.PageID}'`);
        } else if (ref.Kind === 'canvas') {
          if (!isValidPoint(ref.Point)) errors.push(`${ctx}: canvas Anchor requires finite Point`);
        } else {
          const validRef =
            (ref.Kind === 'node' && nodeMap.get(ref.ElementID)?.pageId === ann.PageID) ||
            (ref.Kind === 'group' && groupMap.get(ref.ElementID)?.pageId === ann.PageID) ||
            (ref.Kind === 'edge' && edgeIds.has(ref.ElementID)) ||
            (ref.Kind === 'annotation' && annIds.has(ref.ElementID) && ref.ElementID !== ann.ID);
          if (!validRef) errors.push(`${ctx}: unresolved ${ref.Kind} ElementID '${ref.ElementID}'`);
        }
      });

      // Non-overlapping annotations against other annotations, nodes, and groups on same page
      for (let i = 0; i < annBoxes.length; i++) {
        const aBox = annBoxes[i];
        for (let j = i + 1; j < annBoxes.length; j++) {
          if (aBox.pageId === annBoxes[j].pageId && rectanglesOverlap(aBox, annBoxes[j])) {
            errors.push(`${label}.Annotations: overlapping annotations '${aBox.id}' and '${annBoxes[j].id}'`);
          }
        }
        for (const nBox of nodeBoxes) {
          if (aBox.pageId === nBox.pageId && rectanglesOverlap(aBox, nBox)) {
            errors.push(`${label}.Annotations: annotation '${aBox.id}' overlaps node '${nBox.label}'`);
          }
        }
        for (const gBox of groupBoxes) {
          if (aBox.pageId === gBox.pageId && rectanglesOverlap(aBox, gBox)) {
            errors.push(`${label}.Annotations: annotation '${aBox.id}' overlaps group '${gBox.id}'`);
          }
        }
      }
    }
  }

  // SemanticModel cross-check
  if (doc.SemanticModel !== undefined) {
    const sm = doc.SemanticModel;
    if (!isPlainObject(sm) || !LIBRARY_DIAGRAM_SEMANTIC_KINDS.has(sm.Kind)) {
      errors.push(`${label}.SemanticModel: invalid Kind '${sm?.Kind}'`);
    } else if (sm.Kind === 'flowchart') {
      if (!isPlainObject(sm.Directions)) {
        errors.push(`${label}.SemanticModel.Directions: must be an object`);
      } else {
        for (const [gId, dir] of Object.entries(sm.Directions)) {
          if (!groupMap.has(gId)) errors.push(`${label}.SemanticModel.Directions: unknown group ID '${gId}'`);
          if (dir !== 'TB' && dir !== 'TD' && dir !== 'LR') {
            errors.push(`${label}.SemanticModel.Directions.${gId}: invalid direction '${dir}'`);
          }
        }
      }
    } else if (sm.Kind === 'er') {
      if (!isPlainObject(sm.Entities) || Object.keys(sm.Entities).length === 0) {
        errors.push(`${label}.SemanticModel.Entities: must define entity column metadata`);
      } else {
        for (const [nId, cols] of Object.entries(sm.Entities)) {
          if (!nodeMap.has(nId)) errors.push(`${label}.SemanticModel.Entities: unknown node ID '${nId}'`);
          if (!Array.isArray(cols) || cols.length === 0) {
            errors.push(`${label}.SemanticModel.Entities.${nId}: must list at least one column`);
          }
        }
      }
    } else if (sm.Kind === 'state') {
      if (!isPlainObject(sm.States) || !Array.isArray(sm.Transitions)) {
        errors.push(`${label}.SemanticModel: state model requires States object and Transitions array`);
      } else {
        for (const nId of Object.keys(sm.States)) {
          if (!nodeMap.has(nId)) errors.push(`${label}.SemanticModel.States: unknown node ID '${nId}'`);
        }
        for (const eId of sm.Transitions) {
          if (!edgeIds.has(eId)) errors.push(`${label}.SemanticModel.Transitions: unknown edge ID '${eId}'`);
        }
      }
    }
  }

  return {
    errors,
    nodeCount: Array.isArray(doc.Nodes) ? doc.Nodes.length : 0,
    edgeCount: Array.isArray(doc.Edges) ? doc.Edges.length : 0,
    groupCount: Array.isArray(doc.Groups) ? doc.Groups.length : 0,
    annotationCount: Array.isArray(doc.Annotations) ? doc.Annotations.length : 0,
  };
}

function normalizeSchemaKey(raw) {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/^morecheese:\s*/i, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Parses CodeGen-generated MoreCheese entity classes under `packages/Entities/src/generated/entities/*.ts`
 * into a schema/column/FK catalog keyed by normalized base table name (e.g. `competitionentry`).
 * Zero dependencies — reads the generated Zod schema field descriptions and `@RegisterClass` JSDoc headers.
 */
export function parseMoreCheeseGeneratedEntities(repoRoot) {
  const entitiesDir = path.join(repoRoot, 'packages', 'Entities', 'src', 'generated', 'entities');
  if (!fs.existsSync(entitiesDir)) return null;

  const byTable = new Map();
  const files = fs
    .readdirSync(entitiesDir)
    .filter((f) => f.endsWith('.ts'))
    .sort();

  for (const file of files) {
    const src = fs.readFileSync(path.join(entitiesDir, file), 'utf8');

    // 1. Parse Zod schema blocks keyed by entity display name
    const fieldsByEntityName = new Map();
    const zodRegex =
      /\/\*\*\s*\n\s*\*\s*zod schema definition for the entity ([^\n]+?)\s*\n\s*\*\/\s*\nexport const \w+Schema = z\.object\(\{([\s\S]*?)\n\}\);/g;
    for (const zm of src.matchAll(zodRegex)) {
      const entityName = zm[1].trim();
      const body = zm[2];
      const fields = new Map();
      const fieldRegex = /^\s{4}([A-Za-z0-9_]+):\s*z\.[\s\S]*?\.describe\(`([\s\S]*?)`\),/gm;
      for (const fm of body.matchAll(fieldRegex)) {
        const fieldName = fm[1];
        const desc = fm[2];
        const sqlTypeMatch = /\* SQL Data Type:\s*([^\n*]+)/.exec(desc);
        const fkMatch = /\* Related Entity\/Foreign Key:\s*([^\n*(]+)/.exec(desc);
        fields.set(fieldName, {
          name: fieldName,
          sqlType: sqlTypeMatch ? sqlTypeMatch[1].trim() : null,
          isFk: Boolean(fkMatch),
          relatedEntity: fkMatch ? fkMatch[1].trim() : null,
        });
      }
      fieldsByEntityName.set(entityName, fields);
    }

    // 2. Pair each @RegisterClass entity header with its Schema, Base Table, and Zod fields
    const classRegex = /\/\*\*([\s\S]*?)\*\/\s*\n@RegisterClass\(BaseEntity,\s*'([^']+)'\)/g;
    for (const cm of src.matchAll(classRegex)) {
      const jsdoc = cm[1];
      const entityName = cm[2].trim();
      const schemaMatch = /\* Schema:\s*([A-Za-z0-9_]+)/.exec(jsdoc);
      const tableMatch = /\* Base Table:\s*([A-Za-z0-9_]+)/.exec(jsdoc);
      if (!schemaMatch || !tableMatch) continue;
      const schema = schemaMatch[1].trim();
      const baseTable = tableMatch[1].trim();
      const fields = fieldsByEntityName.get(entityName) ?? new Map();
      byTable.set(normalizeSchemaKey(baseTable), {
        entityName,
        schema,
        baseTable,
        fields,
      });
    }
  }

  return byTable;
}

const RELATED_ENTITY_PARENT_ALIASES = Object.freeze({
  'MJ_BizApps_Common: People': ['commonperson', 'person', 'people'],
  'MJ_BizApps_Common: Organizations': ['commonorganization', 'organization', 'organizations'],
  'MoreCheese: Certifications': ['certification', 'certifications'],
  'MoreCheese: Courses': ['course', 'courses'],
});

const BIZAPPS_ER_DOMAIN_MAP = Object.freeze({
  'commonrelationship': 'Relationship',
  'ordersorderheader': 'Order',
  'orderspaymentheader': 'Payment',
  'orderspayment': 'Payment',
  'committeescommittee': 'Committee',
  'votingelection': 'VotingElection',
});

/**
 * Validates ER `SemanticModel.Entities`, FK badges, SQL schema zones, and solid FK parent edges
 * against MoreCheese generated entity classes (`packages/Entities/src/generated/entities/*.ts`)
 * and BizApps schemas (`data/domain.json`, `generated/gl-accounts/`).
 */
export function validateErSemanticModelSchema(doc, repoRoot, label = 'er-diagram') {
  const errors = [];
  if (!isPlainObject(doc) || doc.SemanticModel?.Kind !== 'er' || !isPlainObject(doc.SemanticModel.Entities)) {
    return errors;
  }

  const mcEntities = parseMoreCheeseGeneratedEntities(repoRoot);
  const nodeById = new Map((doc.Nodes ?? []).map((n) => [n.ID, n]));
  const groupById = new Map((doc.Groups ?? []).map((g) => [g.ID, g]));

  // 1. Validate MoreCheese-owned entities against CodeGen entity classes
  if (mcEntities && mcEntities.size > 0) {
    for (const [nodeId, cols] of Object.entries(doc.SemanticModel.Entities)) {
      const node = nodeById.get(nodeId);
      if (!node || !Array.isArray(cols)) continue;
      const mcEnt = mcEntities.get(normalizeSchemaKey(node.Label));
      if (!mcEnt) continue;

      // (a) Every listed column must exist on the generated entity; FK flags must match real FKs
      for (const col of cols) {
        const colName = String(col?.Name ?? '');
        const fieldDef = mcEnt.fields.get(colName);
        if (!fieldDef) {
          errors.push(
            `${label}.SemanticModel.Entities.${nodeId} (${mcEnt.schema}.${mcEnt.baseTable}): column '${colName}' does not exist in generated entity class`
          );
          continue;
        }
        if (col.FK === true && !fieldDef.isFk) {
          errors.push(
            `${label}.SemanticModel.Entities.${nodeId} (${mcEnt.schema}.${mcEnt.baseTable}): column '${colName}' is marked FK=true but is not a foreign key`
          );
        }
      }

      // (b) Every FK badge on a MoreCheese node must name real FK column(s)
      for (const badge of node.Badges ?? []) {
        if (badge?.Label === 'FK') {
          const fkNames = String(badge.Value ?? '')
            .split(/[/,&]+/)
            .map((s) => s.trim())
            .filter(Boolean);
          for (const fkName of fkNames) {
            const fieldDef = mcEnt.fields.get(fkName);
            if (!fieldDef || !fieldDef.isFk) {
              errors.push(
                `${label}.Nodes.${nodeId} (${mcEnt.schema}.${mcEnt.baseTable}): FK badge '${fkName}' is not a valid foreign key column`
              );
            }
          }
        }
      }

      // (c) Parent SQL zone group must match the entity's actual SQL schema
      if (node.GroupID) {
        const grp = groupById.get(node.GroupID);
        if (grp && !String(grp.Label ?? '').toLowerCase().includes(mcEnt.schema.toLowerCase())) {
          errors.push(
            `${label}.Nodes.${nodeId} (${mcEnt.schema}.${mcEnt.baseTable}): sits in group '${grp.Label}' instead of schema '${mcEnt.schema}'`
          );
        }
      }

      // (d) Solid ER parent edges targeting this MoreCheese entity must originate from a real FK parent
      const allowedParentKeys = new Set();
      for (const fieldDef of mcEnt.fields.values()) {
        if (!fieldDef.isFk || !fieldDef.relatedEntity) continue;
        const aliases = RELATED_ENTITY_PARENT_ALIASES[fieldDef.relatedEntity] ?? [normalizeSchemaKey(fieldDef.relatedEntity)];
        for (const a of aliases) allowedParentKeys.add(a);
      }
      for (const edge of doc.Edges ?? []) {
        if (edge.TargetNodeID !== nodeId || edge.LineStyle === 'dashed') continue;
        const srcNode = nodeById.get(edge.SourceNodeID);
        if (!srcNode) continue;
        const srcKey = normalizeSchemaKey(srcNode.Label);
        if (!allowedParentKeys.has(srcKey)) {
          errors.push(
            `${label}.Edges.${edge.ID}: solid FK edge '${srcNode.Label}' -> '${node.Label}' does not match any FK parent of ${mcEnt.schema}.${mcEnt.baseTable}`
          );
        }
      }
    }
  }

  // 2. Validate BizApps entities against data/domain.json & generated/gl-accounts when present
  const domainPath = path.join(repoRoot, 'data', 'domain.json');
  if (fs.existsSync(domainPath)) {
    const dom = JSON.parse(fs.readFileSync(domainPath, 'utf8'));
    const domEntities = dom?.entities ?? {};
    for (const [nodeId, cols] of Object.entries(doc.SemanticModel.Entities)) {
      const node = nodeById.get(nodeId);
      if (!node || !Array.isArray(cols)) continue;
      const domName = BIZAPPS_ER_DOMAIN_MAP[normalizeSchemaKey(node.Label)];
      if (!domName || !domEntities[domName]?.fields) continue;
      const validFields = new Set(['ID', ...Object.keys(domEntities[domName].fields)]);
      for (const col of cols) {
        const colName = String(col?.Name ?? '');
        if (!validFields.has(colName)) {
          errors.push(
            `${label}.SemanticModel.Entities.${nodeId} (${node.Label}): column '${colName}' does not exist on BizApps schema '${domName}'`
          );
        }
      }
    }
  }

  const glPath = path.join(repoRoot, 'generated', 'gl-accounts', '.gl-accounts.json');
  if (fs.existsSync(glPath)) {
    const glRows = JSON.parse(fs.readFileSync(glPath, 'utf8'));
    const glFields = new Set(['ID', ...Object.keys(glRows?.[0]?.fields ?? {})]);
    for (const [nodeId, cols] of Object.entries(doc.SemanticModel.Entities)) {
      const node = nodeById.get(nodeId);
      if (!node || normalizeSchemaKey(node.Label) !== 'accountingglaccount' || !Array.isArray(cols)) continue;
      for (const col of cols) {
        const colName = String(col?.Name ?? '');
        if (!glFields.has(colName)) {
          errors.push(
            `${label}.SemanticModel.Entities.${nodeId} (${node.Label}): column '${colName}' does not exist on Accounting GLAccount`
          );
        }
      }
    }
  }

  return errors;
}

/**
 * Validates `metadata/artifacts/.diagrams.json`, its external `@file:diagrams/*.json` SchemaVersion 2
 * documents, global UUID uniqueness, SHA-256 content hashes, and links inside
 * `metadata/collections/.icf-library-collections.json`.
 */
export function validateLibraryDiagramArtifacts(repoRoot, registerUUID, errors) {
  const metaRoot = path.join(repoRoot, 'metadata');
  const diagramsMetaPath = path.join(metaRoot, 'artifacts', '.diagrams.json');
  const summary = { libraryDiagrams: 0, libraryDiagramNodes: 0, libraryDiagramEdges: 0, libraryDiagramAnnotations: 0 };

  if (!fs.existsSync(diagramsMetaPath)) {
    errors.push(`Missing ICF Library Diagrams metadata file: ${path.relative(repoRoot, diagramsMetaPath)}`);
    return summary;
  }

  const rawMeta = fs.readFileSync(diagramsMetaPath, 'utf8');
  checkCleanliness(rawMeta, path.relative(repoRoot, diagramsMetaPath), errors);
  const rows = readJson(diagramsMetaPath, errors);
  if (!Array.isArray(rows) || rows.length < LIBRARY_DIAGRAM_MIN_COUNT) {
    errors.push(
      `metadata/artifacts/.diagrams.json: must define at least ${LIBRARY_DIAGRAM_MIN_COUNT} ICF Library Diagram artifacts (found ${Array.isArray(rows) ? rows.length : 0})`
    );
    return summary;
  }

  // Index collection artifact links
  const collectionsPath = path.join(metaRoot, 'collections', '.icf-library-collections.json');
  const linkedArtifacts = new Map(); // artifactIdUpper -> Set<versionIdUpper>
  if (!fs.existsSync(collectionsPath)) {
    errors.push(`Missing ICF Library collections file: ${path.relative(repoRoot, collectionsPath)}`);
  } else {
    const rawCols = fs.readFileSync(collectionsPath, 'utf8');
    checkCleanliness(rawCols, path.relative(repoRoot, collectionsPath), errors);
    const colRows = readJson(collectionsPath, errors) ?? [];
    for (const col of colRows) {
      const colName = col?.fields?.Name ?? '(unnamed collection)';
      registerUUID(col?.primaryKey?.ID, `collection:${colName}`);
      const items = col?.relatedEntities?.['MJ: Collection Artifacts'] ?? [];
      for (const item of items) {
        registerUUID(item?.primaryKey?.ID, `collection-artifact:${colName}`);
        const aId = String(item?.fields?.ArtifactID ?? '').toUpperCase();
        const vId = String(item?.fields?.ArtifactVersionID ?? '').toUpperCase();
        if (UUID_REGEX.test(aId) && UUID_REGEX.test(vId)) {
          if (!linkedArtifacts.has(aId)) linkedArtifacts.set(aId, new Set());
          linkedArtifacts.get(aId).add(vId);
        }
      }
    }
  }

  const seenDocIds = new Set();
  for (const row of rows) {
    const name = row?.fields?.Name ?? '(unnamed diagram)';
    const artifactId = row?.primaryKey?.ID;
    registerUUID(artifactId, `diagram-artifact:${name}`);

    const f = row?.fields ?? {};
    if (f.TypeID !== '@lookup:MJ: Artifact Types.Name=Diagram') {
      errors.push(`diagram-artifact:${name}: TypeID must be '@lookup:MJ: Artifact Types.Name=Diagram' (got '${f.TypeID}')`);
    }
    if (f.EnvironmentID !== '@lookup:MJ: Environments.Name=Default') {
      errors.push(`diagram-artifact:${name}: EnvironmentID must be '@lookup:MJ: Environments.Name=Default'`);
    }
    if (typeof f.UserID !== 'string' || !f.UserID.startsWith('@lookup:MJ: Users.Email=')) {
      errors.push(`diagram-artifact:${name}: UserID must be an @lookup:MJ: Users.Email= reference`);
    }

    const versions = row?.relatedEntities?.['MJ: Artifact Versions'] ?? [];
    if (!Array.isArray(versions) || versions.length === 0) {
      errors.push(`diagram-artifact:${name}: must define at least one MJ: Artifact Versions record`);
      continue;
    }

    for (const ver of versions) {
      const verId = ver?.primaryKey?.ID;
      registerUUID(verId, `diagram-version:${name}`);
      const vf = ver?.fields ?? {};
      if (vf.ArtifactID !== '@parent:ID') {
        errors.push(`diagram-version:${name}: ArtifactID must be '@parent:ID'`);
      }
      if (vf.MimeType !== 'application/vnd.mj.diagram+json') {
        errors.push(`diagram-version:${name}: MimeType must be 'application/vnd.mj.diagram+json' (got '${vf.MimeType}')`);
      }
      if (vf.ContentMode !== 'Text') {
        errors.push(`diagram-version:${name}: ContentMode must be 'Text'`);
      }
      if (typeof vf.Content !== 'string' || !vf.Content.startsWith('@file:diagrams/')) {
        errors.push(`diagram-version:${name}: Content must reference '@file:diagrams/<slug>.json'`);
        continue;
      }

      const filePath = path.resolve(path.dirname(diagramsMetaPath), vf.Content.slice('@file:'.length));
      if (!fs.existsSync(filePath)) {
        errors.push(`diagram-version:${name}: missing @file diagram ${path.relative(repoRoot, filePath)}`);
        continue;
      }

      const buf = fs.readFileSync(filePath);
      const rawDoc = buf.toString('utf8');
      const relDoc = path.relative(repoRoot, filePath);
      checkCleanliness(rawDoc, relDoc, errors);

      const actualHash = crypto.createHash('sha256').update(buf).digest('hex');
      if (vf.ContentHash !== actualHash) {
        errors.push(`diagram-version:${name}: ContentHash mismatch (metadata='${vf.ContentHash}', actual='${actualHash}')`);
      }
      if (String(vf.ContentSizeBytes) !== String(buf.length)) {
        errors.push(`diagram-version:${name}: ContentSizeBytes mismatch (metadata='${vf.ContentSizeBytes}', actual='${buf.length}')`);
      }

      const doc = readJson(filePath, errors);
      if (doc) {
        if (doc.Title !== name) {
          errors.push(`${relDoc}: DiagramDocument.Title '${doc.Title}' must match Artifact Name '${name}'`);
        }
        const normDocId = String(doc.ID ?? '').toLowerCase();
        if (seenDocIds.has(normDocId)) {
          errors.push(`${relDoc}: duplicate DiagramDocument.ID '${normDocId}'`);
        } else if (normDocId) {
          seenDocIds.add(normDocId);
        }
        const docResult = validateLibraryDiagramDocument(doc, relDoc);
        const erSchemaErrors = validateErSemanticModelSchema(doc, repoRoot, relDoc);
        errors.push(...docResult.errors, ...erSchemaErrors);
        if (docResult.errors.length === 0 && erSchemaErrors.length === 0) {
          summary.libraryDiagrams++;
        }
        summary.libraryDiagramNodes += docResult.nodeCount;
        summary.libraryDiagramEdges += docResult.edgeCount;
        summary.libraryDiagramAnnotations += docResult.annotationCount;
      }

      // Verify artifact + version linked in ICF Library collections
      const normArtId = String(artifactId ?? '').toUpperCase();
      const normVerId = String(verId ?? '').toUpperCase();
      if (!linkedArtifacts.get(normArtId)?.has(normVerId)) {
        errors.push(
          `diagram-artifact:${name}: must be linked into metadata/collections/.icf-library-collections.json (ArtifactID=${normArtId}, ArtifactVersionID=${normVerId})`
        );
      }
    }
  }

  return summary;
}

function loadCanonicalIdSet(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const arr = Array.isArray(parsed) ? parsed : [parsed];
  const ids = new Set();
  for (const row of arr) {
    if (row?.primaryKey?.ID) ids.add(String(row.primaryKey.ID).toUpperCase());
  }
  return ids;
}

/**
 * Validates the complete More Cheese workflows metadata tree and Safe Preview fixtures.
 * Returns `{ valid, errors, summary }`.
 */
export function validateMoreCheeseWorkflows(repoRoot = DEFAULT_ROOT, options = {}) {
  const errors = [];
  const metaRoot = path.join(repoRoot, 'metadata');
  const rootSyncPath = path.join(metaRoot, '.mj-sync.json');

  if (!fs.existsSync(rootSyncPath)) {
    return { valid: false, errors: [`Missing ${rootSyncPath}`], summary: null };
  }

  // 1. Validate metadata/.mj-sync.json directoryOrder covers every subdirectory
  const rootSync = readJson(rootSyncPath, errors);
  const declaredOrder = new Set(rootSync?.directoryOrder ?? []);
  const actualDirs = fs
    .readdirSync(metaRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => d.name)
    .sort();
  for (const dir of actualDirs) {
    if (fs.existsSync(path.join(metaRoot, dir, '.mj-sync.json')) && !declaredOrder.has(dir)) {
      errors.push(`metadata/.mj-sync.json directoryOrder is missing '${dir}'`);
    }
  }

  // Track global UUID uniqueness across workflow metadata
  const seenUUIDs = new Map();
  const registerUUID = (id, label) => {
    if (typeof id !== 'string' || !UUID_REGEX.test(id.trim())) {
      errors.push(`${label}: invalid or missing primaryKey.ID (${JSON.stringify(id)})`);
      return;
    }
    const norm = id.trim().toUpperCase();
    if (seenUUIDs.has(norm)) {
      errors.push(`${label}: duplicate primaryKey.ID ${norm} (already used by ${seenUUIDs.get(norm)})`);
    } else {
      seenUUIDs.set(norm, label);
    }
  };

  // 2. Agent categories & Prompt categories
  const categoryNames = new Set();
  for (const file of listDotJsonFiles(path.join(metaRoot, 'agent-categories'))) {
    const raw = fs.readFileSync(file, 'utf8');
    checkCleanliness(raw, path.relative(repoRoot, file), errors);
    const rows = readJson(file, errors) ?? [];
    for (const row of rows) {
      const name = row?.fields?.Name ?? '(unnamed)';
      registerUUID(row?.primaryKey?.ID, `agent-category:${name}`);
      if (row?.fields?.Name) categoryNames.add(row.fields.Name);
    }
  }

  const promptCategoryNames = new Set();
  for (const file of listDotJsonFiles(path.join(metaRoot, 'prompt-categories'))) {
    const raw = fs.readFileSync(file, 'utf8');
    checkCleanliness(raw, path.relative(repoRoot, file), errors);
    const rows = readJson(file, errors) ?? [];
    for (const row of rows) {
      const name = row?.fields?.Name ?? '(unnamed)';
      registerUUID(row?.primaryKey?.ID, `prompt-category:${name}`);
      if (row?.fields?.Name) promptCategoryNames.add(row.fields.Name);
    }
  }

  // 3. Prompts & Nunjucks templates
  const promptNames = new Set(['Default Decision']);
  let templateCount = 0;
  let nunjucksCompiledCount = 0;
  const nunjucksSearchDirs = options.nunjucksSearchDirs ?? [repoRoot, path.resolve(repoRoot, '..', 'MJ')];

  for (const file of listDotJsonFiles(path.join(metaRoot, 'prompts'))) {
    const relFile = path.relative(repoRoot, file);
    const raw = fs.readFileSync(file, 'utf8');
    checkCleanliness(raw, relFile, errors);
    const rows = readJson(file, errors) ?? [];
    for (const row of rows) {
      const name = row?.fields?.Name ?? '(unnamed prompt)';
      registerUUID(row?.primaryKey?.ID, `prompt:${name}`);
      if (row?.fields?.Name) promptNames.add(row.fields.Name);

      const catRef = row?.fields?.CategoryID;
      if (typeof catRef === 'string' && catRef.startsWith('@lookup:MJ: AI Prompt Categories.Name=')) {
        const catName = catRef.slice('@lookup:MJ: AI Prompt Categories.Name='.length);
        if (!promptCategoryNames.has(catName) && catName !== 'MJ: System') {
          errors.push(`prompt:${name}: unresolved prompt category '${catName}'`);
        }
      }

      const templateRef = row?.fields?.TemplateText;
      if (typeof templateRef === 'string' && templateRef.startsWith('@file:')) {
        const tplPath = path.resolve(path.dirname(file), templateRef.slice('@file:'.length));
        if (!fs.existsSync(tplPath)) {
          errors.push(`prompt:${name}: missing @file template ${path.relative(repoRoot, tplPath)}`);
        } else {
          templateCount++;
          const tplRel = path.relative(repoRoot, tplPath);
          const tplSource = fs.readFileSync(tplPath, 'utf8');
          checkCleanliness(tplSource, tplRel, errors);
          errors.push(...validateNunjucksTemplateSyntax(tplSource, tplRel));
          const compiled = tryCompileWithNunjucks(tplSource, tplRel, nunjucksSearchDirs);
          if (compiled.available) {
            if (compiled.error) errors.push(compiled.error);
            else nunjucksCompiledCount++;
          }
        }
      } else {
        errors.push(`prompt:${name}: TemplateText should reference an external @file: template`);
      }

      const models = row?.relatedEntities?.['MJ: AI Prompt Models'] ?? [];
      if (!Array.isArray(models) || models.length === 0) {
        errors.push(`prompt:${name}: must bind at least one MJ: AI Prompt Models entry`);
      } else {
        for (const m of models) {
          registerUUID(m?.primaryKey?.ID, `prompt-model:${name}`);
        }
      }
    }
  }

  // 4. Agents (Sub-Agents + Flagship Flow Workflows)
  const agentFiles = listDotJsonFiles(path.join(metaRoot, 'agents'));
  const allAgents = [];
  const agentNames = new Set();
  const flowAgentsById = new Map();
  const stepIdsByAgentId = new Map();
  let totalSteps = 0;
  let totalPaths = 0;
  let diagramOverlays = 0;
  let diagramGroups = 0;
  let diagramAnnotations = 0;

  for (const file of agentFiles) {
    const relFile = path.relative(repoRoot, file);
    const raw = fs.readFileSync(file, 'utf8');
    checkCleanliness(raw, relFile, errors);
    const rows = readJson(file, errors) ?? [];
    for (const row of rows) {
      allAgents.push({ row, relFile });
      if (row?.fields?.Name) agentNames.add(row.fields.Name);
    }
  }

  for (const { row, relFile } of allAgents) {
    const name = row?.fields?.Name ?? '(unnamed agent)';
    const agentId = row?.primaryKey?.ID;
    registerUUID(agentId, `agent:${name}`);

    const catRef = row?.fields?.CategoryID;
    if (typeof catRef === 'string' && catRef.startsWith('@lookup:MJ: AI Agent Categories.Name=')) {
      const catName = catRef.slice('@lookup:MJ: AI Agent Categories.Name='.length);
      if (!categoryNames.has(catName)) {
        errors.push(`${relFile} (${name}): unresolved CategoryID '${catName}'`);
      }
    }

    const agentPrompts = row?.relatedEntities?.['MJ: AI Agent Prompts'] ?? [];
    for (const ap of agentPrompts) {
      registerUUID(ap?.primaryKey?.ID, `agent-prompt:${name}`);
      const pRef = ap?.fields?.PromptID;
      if (typeof pRef === 'string' && pRef.startsWith('@lookup:MJ: AI Prompts.Name=')) {
        const pName = pRef.slice('@lookup:MJ: AI Prompts.Name='.length);
        if (!promptNames.has(pName)) {
          errors.push(`${relFile} (${name}): unresolved Agent Prompt '${pName}'`);
        }
      }
    }

    const isFlow = row?.fields?.TypeID === '@lookup:MJ: AI Agent Types.Name=Flow';
    if (!isFlow) continue;

    const normAgentId = String(agentId).toUpperCase();
    flowAgentsById.set(normAgentId, { name, relFile, row });

    const steps = row?.relatedEntities?.['MJ: AI Agent Steps'] ?? [];
    if (!Array.isArray(steps) || steps.length === 0) {
      errors.push(`${relFile} (${name}): Flow workflow must declare at least one step`);
      continue;
    }

    const stepByName = new Map();
    const stepById = new Map();
    const stepIdSet = new Set();
    stepIdsByAgentId.set(normAgentId, stepIdSet);
    const startingSteps = [];
    const decisionRegistry = new Map(); // key -> { stepName, questions }
    const boxes = [];

    for (const step of steps) {
      totalSteps++;
      const sName = step?.fields?.Name ?? '(unnamed step)';
      const sId = step?.primaryKey?.ID;
      registerUUID(sId, `step:${name}/${sName}`);
      if (sId) {
        stepById.set(String(sId).toUpperCase(), step);
        stepIdSet.add(String(sId).toUpperCase());
      }
      if (stepByName.has(sName)) {
        errors.push(`${relFile} (${name}): duplicate step name '${sName}'`);
      }
      stepByName.set(sName, step);

      const f = step?.fields ?? {};
      if (f.StartingStep === true || f.StartingStep === 1) {
        startingSteps.push(sName);
      }

      if (!VALID_STEP_TYPES.has(f.StepType)) {
        errors.push(`${relFile} (${name}/${sName}): invalid StepType '${f.StepType}'`);
      }

      // Geometry validation
      if (
        !Number.isFinite(f.PositionX) ||
        !Number.isFinite(f.PositionY) ||
        !Number.isFinite(f.Width) ||
        !Number.isFinite(f.Height) ||
        f.Width < 160 ||
        f.Height < 60
      ) {
        errors.push(`${relFile} (${name}/${sName}): missing or invalid canvas geometry (PositionX/PositionY/Width/Height)`);
      } else {
        boxes.push({
          name: sName,
          PositionX: f.PositionX,
          PositionY: f.PositionY,
          Width: f.Width,
          Height: f.Height,
        });
      }

      // Step-type specific contracts
      const cfg = parseMaybeJsonObject(f.Configuration);
      if (f.StepType === 'Action' && !f.ActionID) {
        errors.push(`${relFile} (${name}/${sName}): Action step requires ActionID`);
      }
      if (f.StepType === 'Prompt') {
        if (!f.PromptID) {
          errors.push(`${relFile} (${name}/${sName}): Prompt step requires PromptID`);
        } else if (typeof f.PromptID === 'string' && f.PromptID.startsWith('@lookup:MJ: AI Prompts.Name=')) {
          const pName = f.PromptID.slice('@lookup:MJ: AI Prompts.Name='.length);
          if (!promptNames.has(pName)) {
            errors.push(`${relFile} (${name}/${sName}): unresolved PromptID '${pName}'`);
          }
        }
      }
      if (f.StepType === 'Sub-Agent') {
        if (!f.SubAgentID) {
          errors.push(`${relFile} (${name}/${sName}): Sub-Agent step requires SubAgentID`);
        } else if (typeof f.SubAgentID === 'string' && f.SubAgentID.startsWith('@lookup:MJ: AI Agents.Name=')) {
          const subName = f.SubAgentID.slice('@lookup:MJ: AI Agents.Name='.length);
          if (!agentNames.has(subName)) {
            errors.push(`${relFile} (${name}/${sName}): unresolved SubAgentID '${subName}'`);
          }
        }
      }
      if (f.StepType === 'Decision') {
        if (!cfg || typeof cfg.key !== 'string' || !DECISION_KEY_REGEX.test(cfg.key)) {
          errors.push(`${relFile} (${name}/${sName}): Decision step requires valid Configuration.key`);
        } else if (decisionRegistry.has(cfg.key)) {
          errors.push(`${relFile} (${name}/${sName}): duplicate Decision key '${cfg.key}'`);
        } else if (!cfg.questions || typeof cfg.questions !== 'object' || Object.keys(cfg.questions).length === 0) {
          errors.push(`${relFile} (${name}/${sName}): Decision step requires at least one question`);
        } else {
          for (const [qKey, qDef] of Object.entries(cfg.questions)) {
            if (!qDef || typeof qDef !== 'object' || !DECISION_ALLOWED_FIELDS[qDef.kind]) {
              errors.push(`${relFile} (${name}/${sName}): invalid Decision question '${qKey}' kind '${qDef?.kind}'`);
            } else if (qDef.kind === 'Choice' && (!Array.isArray(qDef.options) || qDef.options.length < 2)) {
              errors.push(`${relFile} (${name}/${sName}): Choice question '${qKey}' requires at least 2 options`);
            }
          }
          decisionRegistry.set(cfg.key, { stepName: sName, questions: cfg.questions });
        }
      }
      if (f.StepType === 'Wait') {
        const hasDuration = typeof cfg?.durationSeconds === 'number' && Number.isFinite(cfg.durationSeconds) && cfg.durationSeconds > 0;
        const hasUntil = typeof cfg?.until === 'string' && cfg.until.trim().length > 0;
        if (hasDuration === hasUntil) {
          errors.push(`${relFile} (${name}/${sName}): Wait step must set exactly one of Configuration.durationSeconds (>0) or Configuration.until`);
        }
      }
      if (f.StepType === 'External') {
        if (!cfg || typeof cfg.domain !== 'string' || !cfg.domain.trim() || typeof cfg.correlationKey !== 'string' || !cfg.correlationKey.trim()) {
          errors.push(`${relFile} (${name}/${sName}): External step requires Configuration.domain and Configuration.correlationKey`);
        }
      }
      if (f.StepType === 'Human') {
        if (!cfg || typeof cfg.expiresInHours !== 'number' || cfg.expiresInHours <= 0) {
          errors.push(`${relFile} (${name}/${sName}): Human step requires positive Configuration.expiresInHours`);
        }
      }
      if (f.StepType === 'ForEach') {
        if (!cfg || typeof cfg.collectionPath !== 'string' || !cfg.collectionPath.trim()) {
          errors.push(`${relFile} (${name}/${sName}): ForEach step requires Configuration.collectionPath`);
        }
        if (!Number.isInteger(cfg?.maxIterations) || cfg.maxIterations <= 0) {
          errors.push(`${relFile} (${name}/${sName}): ForEach step requires bounded positive integer Configuration.maxIterations`);
        }
        if (f.LoopBodyType === 'Action') {
          if (!f.ActionID) {
            errors.push(`${relFile} (${name}/${sName}): ForEach Action body requires ActionID`);
          }
        } else if (f.LoopBodyType === 'Sub-Agent') {
          if (!f.SubAgentID) {
            errors.push(`${relFile} (${name}/${sName}): ForEach Sub-Agent body requires SubAgentID`);
          } else if (typeof f.SubAgentID === 'string' && f.SubAgentID.startsWith('@lookup:MJ: AI Agents.Name=')) {
            const subName = f.SubAgentID.slice('@lookup:MJ: AI Agents.Name='.length);
            if (!agentNames.has(subName)) {
              errors.push(`${relFile} (${name}/${sName}): ForEach Sub-Agent body references unresolved SubAgentID '${subName}'`);
            }
          }
        } else {
          errors.push(
            `${relFile} (${name}/${sName}): ForEach LoopBodyType '${f.LoopBodyType}' is unsupported at runtime — use 'Action' (e.g. Execute AI Prompt) or 'Sub-Agent'`
          );
        }
      }
    }

    if (startingSteps.length !== 1) {
      errors.push(`${relFile} (${name}): Flow must have exactly 1 StartingStep, found ${startingSteps.length}`);
    }

    // Check card bounding-box collisions
    for (let a = 0; a < boxes.length; a++) {
      for (let b = a + 1; b < boxes.length; b++) {
        if (rectanglesOverlap(boxes[a], boxes[b])) {
          errors.push(`${relFile} (${name}): overlapping step cards '${boxes[a].name}' and '${boxes[b].name}'`);
        }
      }
    }

    // Validate paths, reachability, cycles, ambiguous forks, and decision conditions
    const adj = new Map([...stepByName.keys()].map((k) => [k, []]));
    for (const step of steps) {
      const originName = step?.fields?.Name ?? '';
      const paths = step?.relatedEntities?.['MJ: AI Agent Step Paths'] ?? [];
      let unconditionalCount = 0;

      for (const p of paths) {
        totalPaths++;
        registerUUID(p?.primaryKey?.ID, `path:${name}/${originName}`);
        const pf = p?.fields ?? {};
        const destRef = String(pf.DestinationStepID ?? '');
        let destName = null;
        const lookupMatch = /^@lookup:MJ: AI Agent Steps\.Name=(.+?)&AgentID=@parent:AgentID$/.exec(destRef);
        if (lookupMatch) {
          destName = lookupMatch[1];
          if (!stepByName.has(destName)) {
            errors.push(`${relFile} (${name}/${originName}): dangling path target '${destName}'`);
          }
        } else if (UUID_REGEX.test(destRef)) {
          const targetStep = stepById.get(destRef.toUpperCase());
          if (!targetStep) {
            errors.push(`${relFile} (${name}/${originName}): dangling UUID path target '${destRef}'`);
          } else {
            destName = targetStep.fields.Name;
          }
        } else {
          errors.push(`${relFile} (${name}/${originName}): invalid DestinationStepID '${destRef}'`);
        }

        if (destName === originName) {
          errors.push(`${relFile} (${name}/${originName}): self-loop path is forbidden`);
        }
        if (destName && stepByName.has(destName)) {
          adj.get(originName).push(destName);
        }

        if (typeof pf.Description !== 'string' || pf.Description.trim().length === 0) {
          errors.push(`${relFile} (${name}/${originName}): path requires concise human-readable Description`);
        } else {
          const trimmedDesc = pf.Description.trim();
          const tokens = trimmedDesc.split(/\s+/);
          const wordCount = tokens.filter((t) => /[A-Za-z0-9]/.test(t)).length;
          if (wordCount < MIN_EDGE_LABEL_WORDS) {
            errors.push(
              `${relFile} (${name}/${originName}): path Description '${trimmedDesc}' must contain at least ${MIN_EDGE_LABEL_WORDS} words (use crisp ${MIN_EDGE_LABEL_WORDS}-${MAX_EDGE_LABEL_WORDS} word phrases)`
            );
          } else if (trimmedDesc.length > MAX_EDGE_LABEL_LENGTH || tokens.length > MAX_EDGE_LABEL_WORDS) {
            errors.push(
              `${relFile} (${name}/${originName}): path Description '${trimmedDesc}' exceeds ${MAX_EDGE_LABEL_LENGTH} chars / ${MAX_EDGE_LABEL_WORDS} words (keep edge pills crisp)`
            );
          }
        }

        if (destName && stepByName.has(destName)) {
          const originStep = stepByName.get(originName);
          const destStep = stepByName.get(destName);
          const originBottom = (originStep?.fields?.PositionY ?? 0) + (originStep?.fields?.Height ?? 0);
          const destTop = destStep?.fields?.PositionY ?? 0;
          if (destTop - originBottom < MIN_VERTICAL_STEP_GUTTER) {
            errors.push(
              `${relFile} (${name}): path '${originName}' -> '${destName}' violates vertical top-to-bottom spacing (${destTop - originBottom}px < ${MIN_VERTICAL_STEP_GUTTER}px gutter)`
            );
          }
        }

        const cond = typeof pf.Condition === 'string' ? pf.Condition.trim() : '';
        if (!cond) {
          unconditionalCount++;
        } else {
          const decisionMatches = cond.matchAll(/\bdecisions\.([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)\b/g);
          for (const m of decisionMatches) {
            const [, dKey, qKey, fieldKey] = m;
            const dEntry = decisionRegistry.get(dKey);
            if (!dEntry) {
              errors.push(`${relFile} (${name}/${originName}): condition references unknown Decision key '${dKey}'`);
              continue;
            }
            const qDef = dEntry.questions?.[qKey];
            if (!qDef) {
              errors.push(`${relFile} (${name}/${originName}): condition references unknown Decision question '${dKey}.${qKey}'`);
              continue;
            }
            const allowedFields = DECISION_ALLOWED_FIELDS[qDef.kind];
            if (!allowedFields || !allowedFields.has(fieldKey)) {
              errors.push(`${relFile} (${name}/${originName}): invalid field '${fieldKey}' on ${qDef.kind} decision '${dKey}.${qKey}'`);
            }
          }
        }
      }

      if (unconditionalCount > 1) {
        errors.push(`${relFile} (${name}/${originName}): ${unconditionalCount} unconditional outgoing paths (ambiguous fork)`);
      }
    }

    // Reachability check
    if (startingSteps.length === 1) {
      const visited = new Set();
      const stack = [startingSteps[0]];
      while (stack.length > 0) {
        const curr = stack.pop();
        if (visited.has(curr)) continue;
        visited.add(curr);
        for (const next of adj.get(curr) ?? []) stack.push(next);
      }
      for (const sName of stepByName.keys()) {
        if (!visited.has(sName)) {
          errors.push(`${relFile} (${name}): step '${sName}' is unreachable from StartingStep '${startingSteps[0]}'`);
        }
      }
    }

    // Cycle check (3-color DFS)
    const color = new Map([...stepByName.keys()].map((k) => [k, 0]));
    const dfs = (u) => {
      color.set(u, 1);
      for (const v of adj.get(u) ?? []) {
        if (color.get(v) === 1) {
          errors.push(`${relFile} (${name}): cycle detected involving '${u}' -> '${v}'`);
          return;
        }
        if (color.get(v) === 0) dfs(v);
      }
      color.set(u, 2);
    };
    for (const sName of stepByName.keys()) {
      if (color.get(sName) === 0) dfs(sName);
    }

    // Validate TypeConfiguration.diagram TB overlay (§2.5.1 / §5.9)
    const overlayResult = validateWorkflowDiagramOverlay(row, steps, `${relFile} (${name})`);
    errors.push(...overlayResult.errors);
    if (overlayResult.errors.length === 0) {
      diagramOverlays++;
    }
    diagramGroups += overlayResult.groupCount;
    diagramAnnotations += overlayResult.annotationCount;
  }

  // 5. Scheduled Jobs
  let scheduledJobCount = 0;
  for (const file of listDotJsonFiles(path.join(metaRoot, 'scheduled-jobs'))) {
    const relFile = path.relative(repoRoot, file);
    const raw = fs.readFileSync(file, 'utf8');
    checkCleanliness(raw, relFile, errors);
    const rows = readJson(file, errors) ?? [];
    for (const row of rows) {
      scheduledJobCount++;
      const jName = row?.fields?.Name ?? '(unnamed job)';
      registerUUID(row?.primaryKey?.ID, `scheduled-job:${jName}`);
      const f = row?.fields ?? {};
      if (!CRON_6_FIELD_REGEX.test(String(f.CronExpression ?? '').trim())) {
        errors.push(`${relFile} (${jName}): invalid 6-field CronExpression '${f.CronExpression}'`);
      }
      if (f.RunImmediatelyIfNeverRun !== false) {
        errors.push(`${relFile} (${jName}): workflow schedule must set RunImmediatelyIfNeverRun: false`);
      }
      const cfg = parseMaybeJsonObject(f.Configuration);
      const wfId = String(cfg?.WorkflowAgentID ?? '').toUpperCase();
      const agId = String(cfg?.AgentID ?? '').toUpperCase();
      if (!wfId || wfId !== agId || !flowAgentsById.has(wfId)) {
        errors.push(`${relFile} (${jName}): Configuration.WorkflowAgentID & AgentID must reference a shipped Flow agent`);
      }
    }
  }

  // 6. Safe Preview Fixtures bundle
  const fixturesPath = path.join(repoRoot, 'data', 'workflows', 'icf-preview-fixtures.json');
  let fixtureWorkflowCount = 0;
  if (!fs.existsSync(fixturesPath)) {
    errors.push(`Missing Safe Preview fixtures bundle: ${path.relative(repoRoot, fixturesPath)}`);
  } else {
    const rawFixtures = fs.readFileSync(fixturesPath, 'utf8');
    checkCleanliness(rawFixtures, 'data/workflows/icf-preview-fixtures.json', errors);
    const bundle = readJson(fixturesPath, errors);
    if (bundle) {
      const workflows = bundle.workflows ?? [];
      fixtureWorkflowCount = workflows.length;
      const coveredAgentIds = new Set();

      // Load canonical sets when present (gracefully skipped for small temp test fixtures)
      const canonicalDeals = loadCanonicalIdSet(path.join(repoRoot, 'generated/sales-deals/.sales-deals.json'));
      const canonicalContracts = loadCanonicalIdSet(path.join(repoRoot, 'generated/contracts/.contracts.json'));
      const canonicalCompanies = loadCanonicalIdSet(path.join(repoRoot, 'generated/companies/.companies.json'));
      const canonicalOrgs = loadCanonicalIdSet(path.join(repoRoot, 'generated/organizations/.organizations.json'));
      const canonicalForms = loadCanonicalIdSet(path.join(repoRoot, 'generated/forms/.forms.json'));
      const canonicalCommittees = loadCanonicalIdSet(path.join(repoRoot, 'generated/committees/.committees.json'));
      const canonicalCerts = loadCanonicalIdSet(path.join(repoRoot, 'generated/certifications/.certifications.json'));
      const canonicalProfiles = loadCanonicalIdSet(path.join(repoRoot, 'generated/member-profiles/.member-profiles.json'));
      const canonicalProcesses = loadCanonicalIdSet(path.join(repoRoot, 'metadata/record-processes/.record-processes.json'));

      const checkCanonical = (set, id, label) => {
        if (!set || !id) return;
        if (!set.has(String(id).toUpperCase())) {
          errors.push(`icf-preview-fixtures.json (${label}): canonical ID '${id}' not found in repository seed`);
        }
      };

      for (const wf of workflows) {
        const wfId = String(wf.agentId ?? '').toUpperCase();
        coveredAgentIds.add(wfId);
        if (!flowAgentsById.has(wfId)) {
          errors.push(`icf-preview-fixtures.json (${wf.code}): agentId '${wf.agentId}' does not match any Flow agent in metadata/agents/`);
          continue;
        }
        const validStepIds = stepIdsByAgentId.get(wfId) ?? new Set();
        const wfSteps = flowAgentsById.get(wfId).row?.relatedEntities?.['MJ: AI Agent Steps'] ?? [];
        const stepDefById = new Map(wfSteps.map((s) => [String(s.primaryKey?.ID ?? '').toUpperCase(), s]));
        const stepFixtures = wf.stepFixtures ?? {};
        if (Object.keys(stepFixtures).length === 0) {
          errors.push(`icf-preview-fixtures.json (${wf.code}): must define at least one stepFixture`);
        }
        for (const [stepId, fxVal] of Object.entries(stepFixtures)) {
          const normStepId = stepId.toUpperCase();
          if (!validStepIds.has(normStepId)) {
            errors.push(`icf-preview-fixtures.json (${wf.code}): stepFixture key '${stepId}' is not a step of '${wf.name}'`);
            continue;
          }
          const stepDef = stepDefById.get(normStepId);
          if (stepDef?.fields?.StepType === 'Action' && stepDef?.fields?.ActionOutputMapping && fxVal && typeof fxVal === 'object') {
            const mapping = parseMaybeJsonObject(stepDef.fields.ActionOutputMapping) ?? {};
            for (const rawOutputKey of Object.keys(mapping)) {
              if (!(rawOutputKey in fxVal)) {
                errors.push(
                  `icf-preview-fixtures.json (${wf.code}/${stepDef.fields.Name}): Action fixture missing raw output key '${rawOutputKey}' required by ActionOutputMapping`
                );
              }
            }
          }
        }

        const refs = wf.canonicalRefs ?? {};
        checkCanonical(canonicalCompanies, refs.companyId, `${wf.code}.companyId`);
        checkCanonical(canonicalDeals, refs.dealId, `${wf.code}.dealId`);
        checkCanonical(canonicalContracts, refs.contractId, `${wf.code}.contractId`);
        checkCanonical(canonicalOrgs, refs.organizationId, `${wf.code}.organizationId`);
        checkCanonical(canonicalForms, refs.formId, `${wf.code}.formId`);
        checkCanonical(canonicalCommittees, refs.committeeId, `${wf.code}.committeeId`);
        checkCanonical(canonicalCerts, refs.certificationId, `${wf.code}.certificationId`);
        checkCanonical(canonicalProcesses, refs.recordProcessId, `${wf.code}.recordProcessId`);
        if (Array.isArray(refs.sampleMemberProfileIds)) {
          for (const pid of refs.sampleMemberProfileIds) {
            checkCanonical(canonicalProfiles, pid, `${wf.code}.sampleMemberProfileIds`);
          }
        }
      }

      for (const [agentId, info] of flowAgentsById.entries()) {
        if (!coveredAgentIds.has(agentId)) {
          errors.push(`icf-preview-fixtures.json: missing Safe Preview fixture entry for Flow workflow '${info.name}' (${agentId})`);
        }
      }
    }
  }

  // 7. ICF Library Diagram Artifacts (SchemaVersion 2) & Collection Links
  const diagramSummary = validateLibraryDiagramArtifacts(repoRoot, registerUUID, errors);

  return {
    valid: errors.length === 0,
    errors,
    summary: {
      categories: categoryNames.size,
      prompts: promptNames.size - 1,
      templates: templateCount,
      nunjucksCompiled: nunjucksCompiledCount,
      flowWorkflows: flowAgentsById.size,
      totalSteps,
      totalPaths,
      diagramOverlays,
      diagramGroups,
      diagramAnnotations,
      scheduledJobs: scheduledJobCount,
      previewFixtures: fixtureWorkflowCount,
      libraryDiagrams: diagramSummary.libraryDiagrams,
      libraryDiagramNodes: diagramSummary.libraryDiagramNodes,
      libraryDiagramEdges: diagramSummary.libraryDiagramEdges,
      libraryDiagramAnnotations: diagramSummary.libraryDiagramAnnotations,
      uniqueUUIDs: seenUUIDs.size,
      extraDenylistChecked: buildExtraDenylistRegex() !== null,
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = validateMoreCheeseWorkflows(process.cwd());
  if (!result.valid) {
    console.error(`\n❌ More Cheese Workflows validation FAILED with ${result.errors.length} error(s):\n`);
    for (const err of result.errors) {
      console.error(`  • ${err}`);
    }
    process.exit(1);
  }
  const s = result.summary;
  if (!s.extraDenylistChecked) {
    console.log(
      '::notice::MORE_CHEESE_EXTRA_DENYLIST is not set; optional custom name/company denylist check skipped (ICF email, secret, and third-party branding hygiene checks ran).'
    );
  }
  console.log(
    `✅ More Cheese Workflows & Diagrams valid — ${s.flowWorkflows} Flow workflows (${s.diagramOverlays} TB diagram overlays, ` +
      `${s.diagramGroups} phase groups, ${s.diagramAnnotations} annotations), ${s.totalSteps} steps, ${s.totalPaths} paths, ` +
      `${s.libraryDiagrams} Library Diagrams (${s.libraryDiagramNodes} nodes, ${s.libraryDiagramEdges} edges, ${s.libraryDiagramAnnotations} annotations), ` +
      `${s.prompts} prompts (${s.templates} Nunjucks templates${s.nunjucksCompiled ? `, ${s.nunjucksCompiled} nunjucks.compile() verified` : ''}), ` +
      `${s.scheduledJobs} scheduled jobs, ${s.previewFixtures} Safe Preview fixtures, ${s.uniqueUUIDs} unique UUIDs.`
  );
}

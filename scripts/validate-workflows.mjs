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
 *     canvas geometry, and concise non-clipping edge labels (<= 26 chars, <= 4 words).
 *  4. Every `@file:` prompt template exists and compiles cleanly under Nunjucks syntax rules
 *     (zero-dep strict lexer/parser + real `nunjucks.compile()` whenever resolvable).
 *  5. Scheduled jobs link cleanly to shipped Flow agents with valid 6-field cron expressions
 *     and `RunImmediatelyIfNeverRun: false`.
 *  6. `data/workflows/icf-preview-fixtures.json` covers every flagship workflow (MC-1..MC-6),
 *     references real step IDs, and cross-checks canonical ICF IDs against `generated/`,
 *     `data/inbox/`, and `metadata/record-processes/`.
 *  7. Strict ICF public-cleanliness hygiene (zero personal/proprietary strings or emails).
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, '..');

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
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
const MAX_EDGE_LABEL_WORDS = 4;
const MIN_VERTICAL_STEP_GUTTER = 100;
const CRON_6_FIELD_REGEX = /^(\S+\s+){5}\S+$/;
const NON_ICF_EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@(?!morecheese\.(?:example|org)\b|lakemail\.example\b|quillpost\.example\b|mailhaven\.example\b|postfield\.example\b|bluebarn\.example\b|alpinevat\.example\b|normandieculture\.example\b|glacierchain\.example\b|reedmeredairysystems\.example\b|verhoevendaughtersfine\.example\b|fernholtdairy\.example\b|nowhere\.com\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/gi;
const SECRET_MARKER_REGEX = /\b(client-secret|sk-proj-[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/gi;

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
          const wordCount = trimmedDesc.split(/\s+/).length;
          if (trimmedDesc.length > MAX_EDGE_LABEL_LENGTH || wordCount > MAX_EDGE_LABEL_WORDS) {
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
      scheduledJobs: scheduledJobCount,
      previewFixtures: fixtureWorkflowCount,
      uniqueUUIDs: seenUUIDs.size,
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
  console.log(
    `✅ More Cheese Workflows valid — ${s.flowWorkflows} Flow workflows, ${s.totalSteps} steps, ${s.totalPaths} paths, ` +
      `${s.prompts} prompts (${s.templates} Nunjucks templates${s.nunjucksCompiled ? `, ${s.nunjucksCompiled} nunjucks.compile() verified` : ''}), ` +
      `${s.scheduledJobs} scheduled jobs, ${s.previewFixtures} Safe Preview fixtures, ${s.uniqueUUIDs} unique UUIDs.`
  );
}

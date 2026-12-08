#!/usr/bin/env node
/**
 * Test parity with the upstream adapters (DESIGN.md section 5).
 *
 *   node scripts/parity.mjs --sync <path to a vercel/ai checkout>   re-extract upstream test names
 *   node scripts/parity.mjs                                          print the parity table (PARITY.md)
 *   node scripts/parity.mjs --check                                  fail if a ported name is missing
 *
 * Upstream names (describe/it paths) are stored in tests/UPSTREAM.json with the commit they come
 * from, so the check needs no network. Ours are the QUnit module/test paths in the mapped file.
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const addon = path.join(root, 'packages/ember-ai-sdk');
const require = createRequire(path.join(root, 'package.json'));
const ts = require('typescript');
const { Preprocessor } = require('content-tag');

const manifestPath = path.join(root, 'tests/UPSTREAM.json');

// upstream test file → our port
const FILES = {
  'packages/svelte/src/chat.svelte.test.ts': 'tests/unit/chat-test.ts',
  'packages/svelte/src/completion.svelte.test.ts': 'tests/unit/completion-test.gts',
  'packages/svelte/src/structured-object.svelte.test.ts': 'tests/unit/structured-object-test.gts',
  'packages/vue/src/use-chat.ui.test.ts': 'tests/integration/use-chat-test.gts',
  'packages/vue/src/chat.vue.ui.test.tsx': 'tests/integration/chat-ui-test.gts',
  'packages/vue/src/use-completion.ui.test.ts': 'tests/integration/use-completion-test.gts',
  'packages/vue/src/use-object.ui.test.tsx': 'tests/integration/use-object-test.gts',
};

function literal(node) {
  if (!node) return undefined;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    // `${a} b` → '*' wildcard for the substitutions
    return node.head.text + node.templateSpans.map((s) => '*' + s.literal.text).join('');
  }
  return undefined;
}

/** Walk call expressions `group('name', fn)` / `leaf('name', fn)` and collect leaf paths. */
function extract(source, fileName, groups, leaves) {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out = [];
  const visit = (node, stack) => {
    if (ts.isCallExpression(node)) {
      let callee = node.expression;
      let each = false;
      let modifier;
      // it.each([...])('name', fn), it.skip('name'), describe.each
      if (ts.isCallExpression(callee) && ts.isPropertyAccessExpression(callee.expression)) {
        each = callee.expression.name.text === 'each';
        callee = callee.expression.expression;
      } else if (ts.isPropertyAccessExpression(callee)) {
        modifier = callee.name.text;
        callee = callee.expression;
      }
      const name = ts.isIdentifier(callee) ? callee.text : undefined;
      const title = literal(node.arguments[0]);
      if (name && title !== undefined) {
        const label = each ? title.replace(/%[sdifjo#]|\$\w+/g, '*') : title;
        if (groups.includes(name)) {
          node.arguments.slice(1).forEach((arg) => visit(arg, [...stack, label]));
          return;
        }
        if (leaves.includes(name) || (name === 'QUnit' && leaves.includes(modifier))) {
          out.push({ path: [...stack, label].join(' > '), skipped: modifier === 'skip' || modifier === 'todo', pattern: label.includes('*') });
          return;
        }
      }
    }
    ts.forEachChild(node, (child) => visit(child, stack));
  };
  visit(sf, []);
  return out;
}

function ours(file) {
  const full = path.join(addon, file);
  if (!existsSync(full)) return null;
  let source = readFileSync(full, 'utf8');
  if (file.endsWith('.gts')) source = new Preprocessor().process(source, { filename: full }).code;
  // QUnit: module('a', function (hooks) { test('b', ...) }); skip('c'); test.skip / todo
  return extract(source, full, ['module'], ['test', 'skip', 'todo']).map((t) => t);
}

const args = process.argv.slice(2);

if (args[0] === '--sync') {
  const checkout = path.resolve(args[1] ?? '');
  const commit = execFileSync('git', ['-C', checkout, 'rev-parse', 'HEAD']).toString().trim();
  const files = {};
  for (const upstream of Object.keys(FILES)) {
    const source = readFileSync(path.join(checkout, upstream), 'utf8');
    files[upstream] = extract(source, upstream, ['describe'], ['it', 'test']).map((t) => t.path);
  }
  writeFileSync(manifestPath, JSON.stringify({ repo: 'vercel/ai', commit, files }, null, 2) + '\n');
  console.log(`tests/UPSTREAM.json: ${commit}`);
  process.exit(0);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const toRegExp = (p) => new RegExp('^' + p.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+') + '$');

let missingTotal = 0;
let upstreamTotal = 0;
let passingNames = 0;
let skippedTotal = 0;
const rows = [];
const missingLines = [];
for (const [upstream, file] of Object.entries(FILES)) {
  const names = manifest.files[upstream];
  const port = ours(file) ?? [];
  let found = 0;
  let skipped = 0;
  for (const name of names) {
    const matches = name.includes('*')
      ? port.filter((t) => toRegExp(name).test(t.path))
      : port.filter((t) => t.path === name);
    if (matches.length === 0) {
      missingLines.push(`  ${upstream} → ${file}: missing "${name}"`);
    } else {
      found++;
      if (matches.every((t) => t.skipped)) skipped++;
    }
  }
  upstreamTotal += names.length;
  missingTotal += names.length - found;
  passingNames += found;
  skippedTotal += skipped;
  rows.push(`| \`${upstream}\` | ${names.length} | \`packages/ember-ai-sdk/${file}\` | ${found} | ${skipped} |`);
}

const table = [
  `Upstream: \`${manifest.repo}@${manifest.commit.slice(0, 12)}\`. Generated by \`node scripts/parity.mjs\`.`,
  '',
  '| Upstream test file | Tests | Ember port | Ported (same name) | Skipped |',
  '|---|---|---|---|---|',
  ...rows,
  `| **Total** | **${upstreamTotal}** | | **${passingNames}** | **${skippedTotal}** |`,
].join('\n');

if (args[0] === '--check') {
  if (missingTotal > 0) {
    console.error(`Parity dropped: ${missingTotal} upstream test(s) have no port with the same name:\n${missingLines.join('\n')}`);
    process.exit(1);
  }
  console.log(`Parity: ${passingNames}/${upstreamTotal} upstream tests ported by name (${skippedTotal} skipped).`);
} else {
  console.log(table);
  if (missingLines.length) console.log('\nMissing:\n' + missingLines.join('\n'));
}

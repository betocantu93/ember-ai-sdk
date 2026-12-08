// Loads every page of the built docs site and fails on any page error, console error, failed
// request, or demo that renders nothing or doesn't respond. The docs build alone can't catch a demo
// that crashes at runtime.
//
// Each demo is exercised once: fill its text input (if any), submit (or click its first button),
// and wait for its text to grow, i.e. for the mock model's answer to stream in.
//
//   pnpm build && DOCS_BASE=/ember-ai-sdk/ pnpm docs:build
//   node tests/playwright/docs-smoke.mjs [base=/ember-ai-sdk/]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(import.meta.url);
const require = createRequire(here);
let chromium;
try {
  ({ chromium } = require('@playwright/test'));
} catch {
  ({ chromium } = require('playwright'));
}

const dist = resolve(here, '../../../docs/.vitepress/dist');
const base = process.argv.find((a) => a.startsWith('base='))?.slice(5) ?? process.env.DOCS_BASE ?? '/';
const only = process.argv.find((a) => a.startsWith('only='))?.slice(5);
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!path.startsWith(base)) return res.writeHead(404).end();
  let file = join(dist, path.slice(base.length));
  if (file.endsWith('/')) file += 'index.html';
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, r));
const origin = `http://localhost:${server.address().port}`;

async function htmlPages(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await htmlPages(full)));
    else if (entry.name.endsWith('.html') && entry.name !== '404.html') out.push(relative(dist, full));
  }
  return out;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const problems = [];
let current = '';
page.on('pageerror', (e) => problems.push(`${current}: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && problems.push(`${current}: console: ${m.text()}`));
page.on('response', (r) => r.status() >= 400 && problems.push(`${current}: ${r.status()} ${r.url()}`));

let demos = 0;
const pages = (await htmlPages(dist)).filter((p) => !only || p.includes(only));
for (const path of pages) {
  current = path;
  await page.goto(`${origin}${base}${path}`, { waitUntil: 'networkidle' });
  const count = await page.locator('.ember-demo').count();
  for (let i = 0; i < count; i++) {
    const demo = page.locator('.ember-demo').nth(i);
    const name = (await demo.locator('[data-demo]').getAttribute('data-demo').catch(() => null)) ?? `#${i + 1}`;
    await demo.scrollIntoViewIfNeeded();
    try {
      await demo.locator('.ember-demo__canvas > *').first().waitFor({ timeout: 10_000 });
    } catch {
      problems.push(`${path}: demo ${name} rendered nothing`);
      continue;
    }
    const before = (await demo.innerText()).length;
    const input = demo.locator('textarea, input[type="text"], input:not([type])').first();
    if (await input.count()) {
      await input.fill('What is the weather in Berlin?');
      const submit = demo.locator('button[type="submit"], form button:not([type="button"])').first();
      if (await submit.count()) await submit.click();
      else await input.press('Enter');
    } else {
      const button = demo.locator('button:not([disabled])').first();
      if (await button.count()) await button.click();
    }
    try {
      await page.waitForFunction(
        ([el, n]) => el.innerText.length > n + 20,
        [await demo.elementHandle(), before],
        { timeout: 15_000 },
      );
      demos++;
    } catch {
      problems.push(`${path}: demo ${name} did not respond`);
    }
  }
}
await browser.close();
server.close();

if (problems.length) {
  console.error(`docs smoke: ${problems.length} problem(s)\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(`docs smoke: ${pages.length} pages, ${demos} demos rendered and answered, no errors`);

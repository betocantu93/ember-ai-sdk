// Runs a built QUnit page (dist-tests) in headless Chromium and prints failures.
// Usage: node scripts/qunit-run.mjs <dist-tests dir> [/tests/index.html?filter=...]
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const root = process.argv[2]; const page_ = process.argv[3] || '/tests/index.html';
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.map': 'application/json' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = srv.address().port;
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('console', m => { if (m.type() === 'error' || process.env.V) console.log('[console.' + m.type() + ']', m.text()); });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(`http://localhost:${port}${page_}${page_.includes('?')?'&':'?'}hidepassed`);
await page.waitForFunction(() => document.querySelector('#qunit-testresult-display')?.textContent?.includes('completed'), null, { timeout: Number(process.env.T || 120000) }).catch(() => console.log('timeout'));
console.log(await page.evaluate(() => document.querySelector('#qunit-testresult-display')?.textContent));
const fails = await page.evaluate(() => [...document.querySelectorAll('#qunit-tests > li.fail')].map(li => li.querySelector('.module-name')?.textContent + ' > ' + li.querySelector('.test-name')?.textContent + '\n   ' + [...li.querySelectorAll('.fail .test-message, .fail .test-diff, .fail .test-source')].map(e => e.textContent.slice(0, 600)).join('\n   ')));
console.log(fails.join('\n'));
await browser.close(); srv.close();

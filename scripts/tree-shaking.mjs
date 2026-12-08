#!/usr/bin/env node
/**
 * Tree-shaking check (DESIGN.md 2.2): bundle consumers that import one export each from the
 * built addon and assert the others are dropped. Ember, Glimmer and `ai` stay external: the
 * question is whether ember-ai-sdk's own modules shake.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'examples/ember/package.json'));
const { build } = await import(require.resolve('vite'));

const external = (id) => !id.startsWith('.') && !path.isAbsolute(id) && !id.startsWith('ember-ai-sdk');

// markers: strings only present in each module's code
const markers = {
  Chat: 'EmberChatState',
  Completion: 'callCompletionApi',
  StructuredObject: 'parsePartialJson',
  MessageParts: 'componentFor',
};

const cases = [
  { name: 'Chat from the root entry', code: `import { Chat } from 'ember-ai-sdk'; export default Chat;`, keep: ['Chat'] },
  { name: 'Completion from the root entry', code: `import { Completion } from 'ember-ai-sdk'; export default Completion;`, keep: ['Completion'] },
  { name: 'useObject from the root entry', code: `import { useObject } from 'ember-ai-sdk'; export default useObject;`, keep: ['StructuredObject'] },
  { name: 'MessageParts subpath', code: `import { MessageParts } from 'ember-ai-sdk/message-parts'; export default MessageParts;`, keep: ['MessageParts'] },
];

// inside the examples package, so 'ember-ai-sdk' resolves to the workspace build
const dir = mkdtempSync(path.join(root, 'examples/ember/.shake-'));
let failed = false;
for (const c of cases) {
  const entry = path.join(dir, 'entry.js');
  writeFileSync(entry, c.code);
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    root: path.join(root, 'examples/ember'),
    build: {
      write: false,
      minify: false,
      lib: { entry, formats: ['es'], fileName: 'out' },
      rollupOptions: { external },
    },
  });
  const output = (Array.isArray(result) ? result[0] : result).output.map((o) => o.code ?? '').join('\n');
  const present = Object.entries(markers).filter(([, marker]) => output.includes(marker)).map(([name]) => name);
  const unexpected = present.filter((name) => !c.keep.includes(name));
  const missing = c.keep.filter((name) => !present.includes(name));
  const ok = unexpected.length === 0 && missing.length === 0;
  failed ||= !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${c.name}: ${(output.length / 1024).toFixed(1)} kB, contains [${present.join(', ')}]`);
}
rmSync(dir, { recursive: true, force: true });
if (failed) process.exit(1);

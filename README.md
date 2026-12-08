# ember-ai-sdk

The [AI SDK UI](https://ai-sdk.dev/docs/ai-sdk-ui) layer (`useChat`, `useCompletion`, `useObject`) for
Ember, built on the framework-agnostic `ai` package like `@ai-sdk/svelte` and `@ai-sdk/vue`.

- Package: [`packages/ember-ai-sdk`](packages/ember-ai-sdk) (npm `ember-ai-sdk`)
- Docs with live demos: https://betocantu93.github.io/ember-ai-sdk/
- Examples app: [`examples/ember`](examples/ember), every upstream UI example ported; runs with no API key
  (`pnpm dev`, then open the printed URL; set `OPENAI_API_KEY` to use OpenAI instead of the mock model)
- Design, API mapping and parity tables: [DESIGN.md](DESIGN.md)
- Releasing: [RELEASE.md](RELEASE.md)

```sh
pnpm install
pnpm build          # the addon
pnpm test           # QUnit, incl. the upstream svelte/vue adapter tests ported 1:1
pnpm test:e2e       # Playwright over the examples app
pnpm docs:dev       # docs site
node scripts/parity.mjs   # upstream test parity table
```

Apache-2.0.

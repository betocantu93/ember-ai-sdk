# Release process

Only `packages/ember-ai-sdk` is published; every other workspace package (examples, docs, playwright) is private.

## How to release

1. Bump `version` in `packages/ember-ai-sdk/package.json` and push to `main`.
2. When CI passes on that commit, `.github/workflows/publish.yml` sees the version is not on npm yet,
   stages it on npm with provenance, and creates the `v<version>` tag and GitHub release (notes
   generated from the commits).
3. Approve the staged version: npmjs.com → Staged Packages → Approve, or from a terminal
   `npm stage list ember-ai-sdk` then `npm stage approve <stage-id>` (asks for 2FA). Until then
   `latest` stays on the previous version. A push that reaches main before you approve fails the
   Publish job (that version is already staged); approve and it settles.

Pushes that don't change the version publish nothing. To retry a failed publish, run the Publish
workflow by hand (Actions → Publish → Run workflow).

## Auth

npm trusted publishing (OIDC), no token. The trusted publisher on npmjs.com for `ember-ai-sdk` names
this repository, the `publish.yml` workflow and the `release` GitHub environment (the job declares
`environment: release`; both must match). Its permission is stage publish, so the workflow runs `npm stage publish`
(a plain `npm publish` is refused) and the version goes public only after a maintainer approves it.

## One-time setup (maintainer)

1. **npm trusted publisher.** `ember-ai-sdk` is unclaimed, so the first version has to exist before npm lets you
   configure it: publish `0.1.0` once by hand (`pnpm build && cd packages/ember-ai-sdk && npm publish --access public`),
   then on npmjs.com → `ember-ai-sdk` → Settings → Trusted publishing, add GitHub Actions with repository
   `betocantu93/ember-ai-sdk`, workflow `publish.yml`, environment `release`, permission stage publish.
2. **GitHub environment.** Settings → Environments → New environment `release` (optionally require a reviewer).
3. **Pages.** Settings → Pages → Source: GitHub Actions. Docs deploy from `docs.yml` to
   https://betocantu93.github.io/ember-ai-sdk/.

## License

Apache-2.0, like upstream `vercel/ai`: the adapter code, tests and examples are ported from it.

## Checks

```sh
pnpm --filter ember-ai-sdk lint:publish   # build + publint
pnpm dlx @embroider/try apply ember-lts-6.8 --cwd packages/ember-ai-sdk   # try one Ember version locally
node scripts/parity.mjs           # upstream test parity table
node scripts/tree-shaking.mjs     # consumer bundles drop unused exports
```

CI runs QUnit on every scenario in `packages/ember-ai-sdk/.try.mjs` (Ember 6.8 LTS, 6.12 LTS, latest,
beta, alpha), the upstream test-name parity check, the tree-shaking check, the examples e2e suite on
Chromium, Firefox and WebKit, and the docs build + smoke test.


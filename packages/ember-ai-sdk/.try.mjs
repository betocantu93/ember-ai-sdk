// Ember versions ember-ai-sdk is tested against (DESIGN.md 2.1). The floor, 6.8, is the first LTS
// with `@ember/reactive/collections` (trackedArray, trackedObject), which the chat state uses.
const scenario = (name, version) => ({
  name,
  npm: { devDependencies: { 'ember-source': `npm:ember-source@${version}` } },
});

export default {
  scenarios: [
    scenario('ember-lts-6.8', '~6.8.0'),
    scenario('ember-lts-6.12', '~6.12.0'),
    scenario('ember-latest', 'latest'),
    scenario('ember-beta', 'beta'),
    scenario('ember-alpha', 'alpha'),
  ],
};

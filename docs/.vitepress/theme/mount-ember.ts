/**
 * The bridge between VitePress (Vue) and Ember: everything that touches Ember at runtime lives here
 * and in `docs/demos/`, and is only loaded in the browser (see EmberDemo.vue).
 *
 * `renderComponent` renders a component into an element with no Application, router or resolver.
 * All demos share one plain-object owner (ember-source caches one renderer per owner). ember-ai-sdk
 * only uses the owner as a key for id-sharing (`useCompletion(this, { id })`), so `{}` is enough.
 *
 * The demos call the example API routes (`/api/*`): `installMockApi` answers them in the browser
 * with the scripted mock model, so the docs need no server and no key.
 */
import { renderComponent } from '@ember/renderer';
import { installMockApi } from 'ember-examples/server/browser.ts';
import 'ember-examples/styles.css';

installMockApi();

const owner = {};

export function mount(component: object, into: Element): { destroy(): void } {
  return renderComponent(component, { into, owner });
}

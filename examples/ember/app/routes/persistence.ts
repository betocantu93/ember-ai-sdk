// Port of examples/ai-e2e-next/app/chat/persistence/page.tsx: create a chat and redirect to it.
// Upstream's `createChat()` writes an empty chat file on the server; an unknown id loads as an
// empty chat here, so the id is generated on the client.
import Route from '@ember/routing/route';
import { service } from '@ember/service';
import type RouterService from '@ember/routing/router-service';
import { generateId } from 'ai';

export default class PersistenceRoute extends Route {
  @service declare router: RouterService;

  beforeModel() {
    this.router.replaceWith('persistence-id', generateId());
  }
}

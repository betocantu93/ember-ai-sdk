// The persistence example (examples/ember/app/examples/persistence.gts) with a fixed chat id, as the
// examples app's /persistence/:id route renders it: the stored messages are loaded first. The mock
// server stores chats in localStorage, so the conversation survives a page reload.
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import type Owner from '@ember/owner';
import type { UIMessage } from 'ai';
import PersistenceChat from 'ember-examples/examples/persistence.gts';

const id = 'docs-persistence';

export default class PersistenceDemo extends Component {
  @tracked loaded = false;
  messages: UIMessage[] = [];

  constructor(owner: Owner, args: object) {
    super(owner, args);
    void fetch(`/api/chat/persistence/${id}`)
      .then((response) => response.json())
      .then((messages: UIMessage[]) => {
        this.messages = messages;
        this.loaded = true;
      });
  }

  <template>
    {{#if this.loaded}}
      <PersistenceChat @id={{id}} @initialMessages={{this.messages}} />
    {{/if}}
  </template>
}

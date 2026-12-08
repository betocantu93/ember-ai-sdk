// The resume example (examples/ember/app/examples/resume.gts), as the examples app's /resume/:id
// route renders it: the stored messages are loaded, then the chat resumes an active stream. The id
// is kept for this page load, so navigating to another docs page and back while an answer streams
// remounts the chat and resumes the stream.
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import type Owner from '@ember/owner';
import { generateId, type UIMessage } from 'ai';
import ResumeChat from 'ember-examples/examples/resume.gts';

const id = `docs-${generateId()}`;

export default class ResumeDemo extends Component {
  @tracked loaded = false;
  messages: UIMessage[] = [];

  constructor(owner: Owner, args: object) {
    super(owner, args);
    void fetch(`/api/chat/resume/${id}`)
      .then((response) => response.json())
      .then((messages: UIMessage[]) => {
        this.messages = messages;
        this.loaded = true;
      });
  }

  <template>
    {{#if this.loaded}}
      <ResumeChat @id={{id}} @autoResume={{true}} @initialMessages={{this.messages}} />
    {{/if}}
  </template>
}

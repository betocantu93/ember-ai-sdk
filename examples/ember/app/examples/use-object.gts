// Port of examples/nuxt-openai/pages/use-object/index.vue
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import { useObject } from 'ember-ai-sdk';
import { notificationSchema } from '#server/schemas/notification-schema.ts';

const isPresent = (value: unknown) => value != null;

export default class UseObjectExample extends Component {
  object = useObject(this, {
    api: '/api/use-object',
    schema: notificationSchema,
  });

  <template>
    <div class="ai-example">
      <div class="row">
        <button
          type="button"
          disabled={{this.object.loading}}
          {{on "click" (fn this.object.submit "Messages during finals week.")}}
        >
          Generate notifications
        </button>
      </div>

      {{#if this.object.error}}
        <div class="error">
          An error occurred.
          {{this.object.error.message}}
        </div>
      {{/if}}

      {{#if this.object.loading}}
        <div class="muted" data-testid="loading">
          <div>Loading...</div>
          <button type="button" class="secondary" {{on "click" this.object.stop}}>STOP</button>
        </div>
      {{/if}}

      <div class="muted">
        <button type="button" class="secondary" {{on "click" this.object.clear}}>Clear</button>
      </div>

      <div class="notifications">
        {{#each this.object.object.notifications as |notification|}}
          <div class="notification" data-testid="notification">
            <div class="row spread">
              <strong>{{notification.name}}</strong>
              <span class="muted small">
                {{notification.minutesAgo}}
                {{#if (isPresent notification.minutesAgo)}}
                  minutes ago{{/if}}
              </span>
            </div>
            <p>{{notification.message}}</p>
          </div>
        {{/each}}
      </div>
    </div>
  </template>
}

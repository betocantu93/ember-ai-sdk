// Port of examples/ai-e2e-next/components/tool/weather-with-approval-view.tsx, as a part component
// for <MessageParts> (`@part` is the `tool-weather` part, `@chat` gives `addToolApprovalResponse`)
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import type { PartSignature } from 'ember-ai-sdk';
import type { OpenAIWeatherToolApprovalAgentUIMessage } from '#server/agent/openai/weather-tool-approval-agent.ts';

const reasonText = (reason: string | undefined) => (reason != null ? ` Reason: ${reason}` : '');

export default class WeatherWithApprovalView extends Component<
  PartSignature<OpenAIWeatherToolApprovalAgentUIMessage, 'tool-weather'>
> {
  respond = (approved: boolean) => {
    const invocation = this.args.part;
    if (invocation.state !== 'approval-requested') return;
    void this.args.chat?.addToolApprovalResponse({
      id: invocation.approval.id,
      approved,
    });
  };

  <template>
    {{#let @part as |invocation|}}
      {{#if (eq invocation.state "approval-requested")}}
        {{#unless invocation.approval.isAutomatic}}
          <div class="muted">
            Can I retrieve the weather for {{invocation.input.city}}?
            <div>
              <button type="button" {{on "click" (fn this.respond true)}}>Approve</button>
              <button type="button" class="danger" {{on "click" (fn this.respond false)}}>Deny</button>
            </div>
          </div>
        {{/unless}}
      {{else if (eq invocation.state "approval-responded")}}
        {{#if invocation.approval.isAutomatic}}
          <div class="muted">
            Weather tool execution for
            <span class="font-semibold">{{invocation.input.city}}</span>
            was automatically
            {{#if invocation.approval.approved}}<span class="text-green">approved</span>{{else}}<span class="text-red">denied</span>{{/if}}.{{reasonText invocation.approval.reason}}
          </div>
        {{else}}
          <div class="muted">
            Can I retrieve the weather for {{invocation.input.city}}?
            <div>{{if invocation.approval.approved "Approved" "Denied"}}</div>
          </div>
        {{/if}}
      {{else if (eq invocation.state "output-available")}}
        {{#if invocation.approval}}
          <div class="muted">
            Weather tool execution for
            <span class="font-semibold">{{invocation.input.city}}</span>
            was{{if invocation.approval.isAutomatic " automatically"}}
            {{#if invocation.approval.approved}}<span class="text-green">approved</span>{{else}}<span class="text-red">denied</span>{{/if}}.{{reasonText invocation.approval.reason}}
          </div>
        {{/if}}
        <div class="muted">
          {{#if (eq invocation.output.state "loading")}}
            Fetching weather information...
          {{else}}
            Weather in {{invocation.input.city}}: {{invocation.output.weather}}
          {{/if}}
        </div>
      {{else if (eq invocation.state "output-denied")}}
        <div class="muted">
          Weather tool execution for
          <span class="font-semibold">{{invocation.input.city}}</span>
          was{{if invocation.approval.isAutomatic " automatically"}}
          <span class="text-red">denied</span>.{{reasonText invocation.approval.reason}}
        </div>
      {{else if (eq invocation.state "output-error")}}
        <div class="error">Error: {{invocation.errorText}}</div>
      {{/if}}
    {{/let}}
  </template>
}

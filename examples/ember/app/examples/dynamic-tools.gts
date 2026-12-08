// Port of examples/ai-e2e-next/app/chat/dynamic-tools/page.tsx
import Component from '@glimmer/component';
import type { TOC } from '@ember/component/template-only';
import { DefaultChatTransport } from 'ai';
import { MessageParts, useChat, type PartComponents, type PartSignature } from 'ember-ai-sdk';
import ChatInput from '../components/chat-input.gts';
import type { ToolsMessage } from '#server/routes/dynamic-tools.ts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = [
  'Where am I?',
  'What is the weather in Berlin?',
];

const json = (value: unknown) => JSON.stringify(value, null, 2);
const isOneOf = (state: string, ...states: string[]) => states.includes(state);

const TextPart: TOC<PartSignature<ToolsMessage, 'text'>> = <template>
  <div class="text-part">{{@part.text}}</div>
</template>;

const StepStartPart: TOC<PartSignature<ToolsMessage, 'step-start'>> = <template>
  {{#if @index}}
    <div class="muted"><hr /></div>
  {{/if}}
</template>;

const DynamicToolPart: TOC<PartSignature<ToolsMessage, 'dynamic-tool'>> = <template>
  {{#if (isOneOf @part.state "input-streaming" "input-available" "output-available")}}
    <pre data-testid="dynamic-tool">{{json @part}}</pre>
  {{else if (eq @part.state "output-error")}}
    <div class="error">Error: {{@part.errorText}}</div>
  {{/if}}
</template>;

const WeatherPart: TOC<PartSignature<ToolsMessage, 'tool-getWeatherInformation'>> = <template>
  {{#if (eq @part.state "input-streaming")}}
    {{! example of pre-rendering streaming tool calls: }}
    <pre>{{json @part.input}}</pre>
  {{else if (eq @part.state "input-available")}}
    <div class="muted">Getting weather information for {{@part.input.city}}...</div>
  {{else if (eq @part.state "output-available")}}
    <div class="muted">Weather in {{@part.input.city}}: {{@part.output}}</div>
  {{else if (eq @part.state "output-error")}}
    <div class="error">Error: {{@part.errorText}}</div>
  {{/if}}
</template>;

const parts: PartComponents<ToolsMessage> = {
  text: TextPart,
  'step-start': StepStartPart,
  'dynamic-tool': DynamicToolPart,
  'tool-getWeatherInformation': WeatherPart,
};

export default class DynamicToolsExample extends Component {
  chat = useChat<ToolsMessage>(this, {
    transport: new DefaultChatTransport({ api: '/api/chat/dynamic-tools' }),
  });

  send = (text: string) => void this.chat.sendMessage({ text });

  <template>
    <div class="e2e-chat">
      {{#each this.chat.messages key="id" as |message|}}
        <div class="message" data-testid="message-{{message.role}}">
          <strong>{{message.role}}: </strong>
          <MessageParts @message={{message}} @components={{parts}} />
          <br />
        </div>
      {{/each}}

      <ChatInput @status={{this.chat.status}} @onSubmit={{this.send}} @suggestions={{SUGGESTIONS}} />
    </div>
  </template>
}

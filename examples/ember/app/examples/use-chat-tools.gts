// Port of examples/nuxt-openai/pages/use-chat-tools/index.vue
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import { useChat } from 'ember-ai-sdk';
import { DefaultChatTransport, type UIMessage } from 'ai';
import Suggestions from '../components/suggestions.gts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = ['What is the weather in Berlin?', 'Where am I?'];

// upstream casts `part.input` inline; here the tools are typed on the message
export type ToolsMessage = UIMessage<
  unknown,
  never,
  {
    getWeatherInformation: { input: { city: string }; output: string };
    askForConfirmation: { input: { message: string }; output: string };
    getLocation: { input: Record<string, never>; output: string };
  }
>;

const json = (value: unknown) => JSON.stringify(value, null, 2);

export default class UseChatToolsExample extends Component {
  chat = useChat<ToolsMessage>(this, {
    // run client-side tools that are automatically executed:
    onToolCall: async ({ toolCall }) => {
      // artificial 2 second delay
      await new Promise((resolve) => setTimeout(resolve, 2000));

      if (toolCall.toolName === 'getLocation') {
        const cities = ['New York', 'Los Angeles', 'Chicago', 'San Francisco'];
        const location = cities[Math.floor(Math.random() * cities.length)]!;

        // upstream awaits this, which deadlocks in `ai` v7: onToolCall runs inside the chat's
        // serial job that processes the stream, and addToolOutput queues another job behind it
        // (the AI SDK docs say not to await addToolOutput in onToolCall)
        void this.chat.addToolOutput({
          toolCallId: toolCall.toolCallId,
          tool: 'getLocation',
          output: location,
        });
      }
    },
    transport: new DefaultChatTransport({
      api: '/api/use-chat-tools',
    }),
  });

  @tracked input = '';

  handleSubmit = (e: Event) => {
    e.preventDefault();
    void this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  updateInput = (e: Event) => {
    this.input = (e.target as HTMLInputElement).value;
  };

  confirm = (toolCallId: string, output: string) => {
    void this.chat.addToolOutput({ toolCallId, tool: 'askForConfirmation', output });
  };

  get suggestionsDisabled() {
    return this.chat.status !== 'ready';
  }

  /** A suggestion chip: sends the prompt like the form does. */
  pick = (text: string) => void this.chat.sendMessage({ text });

  <template>
    <div class="ai-example">
      {{#each this.chat.messages key="id" as |message|}}
        <div data-testid="message-{{message.role}}">
          <strong>{{message.role}}: </strong>
          {{#each message.parts as |part|}}
            {{#if (eq part.type "text")}}
              <span class="pre-wrap">{{part.text}}</span>
            {{else if (eq part.type "tool-askForConfirmation")}}
              {{#if (eq part.state "input-available")}}
                <div class="muted">
                  {{part.input.message}}
                  <div class="row">
                    <button type="button" {{on "click" (fn this.confirm part.toolCallId "Yes, confirmed.")}}>
                      Yes
                    </button>
                    <button type="button" class="secondary" {{on "click" (fn this.confirm part.toolCallId "No, denied")}}>
                      No
                    </button>
                  </div>
                </div>
              {{/if}}
              {{#if (eq part.state "output-available")}}
                <div class="muted">
                  Location access allowed: {{part.output}}
                </div>
              {{/if}}
            {{else if (eq part.type "tool-getLocation")}}
              {{#if (eq part.state "input-available")}}
                <div class="muted">
                  Getting location...
                </div>
              {{/if}}
              {{#if (eq part.state "output-available")}}
                <div class="muted">
                  Location: {{part.output}}
                </div>
              {{/if}}
            {{else if (eq part.type "tool-getWeatherInformation")}}
              {{#if (eq part.state "input-streaming")}}
                <pre>{{json part}}</pre>
              {{/if}}
              {{#if (eq part.state "input-available")}}
                <div class="muted">
                  Getting weather information for {{part.input.city}}...
                </div>
              {{/if}}
              {{#if (eq part.state "output-available")}}
                <div class="muted">
                  Weather in {{part.input.city}}: {{part.output}}
                </div>
              {{/if}}
            {{/if}}
            <br />
          {{/each}}
        </div>
      {{/each}}

      <Suggestions @prompts={{SUGGESTIONS}} @onPick={{this.pick}} @disabled={{this.suggestionsDisabled}} />
      <form {{on "submit" this.handleSubmit}}>
        <input value={{this.input}} placeholder="Say something..." {{on "input" this.updateInput}} />
      </form>
    </div>
  </template>
}

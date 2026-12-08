// Port of examples/sveltekit-openai/src/routes/chat/+page.svelte (and chat/[id] with @id)
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import { useChat } from 'ember-ai-sdk';
import type { UIMessage } from 'ai';
import Suggestions from '../components/suggestions.gts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = ['What is the weather in Berlin?', 'Where am I?', 'Hello!'];

export type ChatMessage = UIMessage<
  unknown,
  never,
  {
    getWeatherInformation: { input: { city: string }; output: string };
    askForConfirmation: { input: { message: string }; output: string };
    getLocation: { input: Record<string, never>; output: string };
  }
>;

function mapRoleToClass(role: string) {
  return role === 'assistant' ? 'bubble assistant' : 'bubble user';
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

export default class ChatExample extends Component<{ Args: { id?: string; links?: boolean } }> {
  @tracked input = '';

  chat = useChat<ChatMessage>(this, {
    id: this.args.id,
    // run client-side tools that are automatically executed:
    onToolCall: async ({ toolCall }) => {
      // artificial 2 second delay
      await new Promise((resolve) => setTimeout(resolve, 2000));

      if (toolCall.toolName === 'getLocation') {
        const cities = ['New York', 'Los Angeles', 'Chicago', 'San Francisco'];
        const location = cities[Math.floor(Math.random() * cities.length)]!;

        // not awaited: onToolCall runs inside the chat's serial update job, and addToolOutput
        // queues another job behind it (awaiting it here deadlocks, see the AI SDK docs)
        void this.chat.addToolOutput({
          toolCallId: toolCall.toolCallId,
          tool: 'getLocation',
          output: location,
        });
      }
    },
  });

  get disabled() {
    return this.chat.status !== 'ready';
  }

  handleSubmit = (e: Event) => {
    e.preventDefault();
    void this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  updateInput = (e: Event) => {
    this.input = (e.target as HTMLTextAreaElement).value;
  };

  onKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.handleSubmit(event);
    }
  };

  confirm = (toolCallId: string, output: string) => {
    void this.chat.addToolOutput({ toolCallId, tool: 'askForConfirmation', output });
  };

  /** A suggestion chip: sends the prompt like the form does. */
  pick = (text: string) => void this.chat.sendMessage({ text });

  <template>
    <main class="chat">
      <div class="messages">
        {{#each this.chat.messages key="id" as |message|}}
          <div class="{{mapRoleToClass message.role}}" data-testid="message-{{message.role}}">
            {{#each message.parts as |part|}}
              {{#if (eq part.type "text")}}
                <span class="pre-wrap">{{part.text}}</span>
              {{else if (eq part.type "tool-askForConfirmation")}}
                {{#if (eq part.state "input-available")}}
                  <div class="tool">
                    {{part.input.message}}
                    <div class="row">
                      <button type="button" {{on "click" (fn this.confirm part.toolCallId "Yes, confirmed")}}>Yes</button>
                      <button type="button" class="secondary" {{on "click" (fn this.confirm part.toolCallId "No, denied")}}>No</button>
                    </div>
                  </div>
                {{else if (eq part.state "output-available")}}
                  <div class="muted">{{part.output}}</div>
                {{/if}}
              {{else if (eq part.type "tool-getLocation")}}
                {{#if (eq part.state "input-available")}}
                  <div class="muted">Getting location...</div>
                {{else if (eq part.state "output-available")}}
                  <div class="muted">Location: {{part.output}}</div>
                {{/if}}
              {{else if (eq part.type "tool-getWeatherInformation")}}
                {{#if (eq part.state "input-streaming")}}
                  <pre>{{json part}}</pre>
                {{else if (eq part.state "input-available")}}
                  <div class="muted">Getting weather information for {{part.input.city}}...</div>
                {{else if (eq part.state "output-available")}}
                  <div class="muted">Weather in {{part.input.city}}: {{part.output}}</div>
                {{/if}}
              {{/if}}
            {{/each}}
          </div>
        {{/each}}
      </div>
      <form class="composer" {{on "submit" this.handleSubmit}}>
        <p data-testid="status">{{this.chat.status}}</p>
        {{#if @links}}
          <div class="row">
            <a href="chat/1">chat 1</a>
            <a href="chat/2">chat 2</a>
            <a href="chat/3">chat 3</a>
          </div>
        {{/if}}
        <Suggestions @prompts={{SUGGESTIONS}} @onPick={{this.pick}} @disabled={{this.disabled}} />
        <textarea
          placeholder="Send a message..."
          value={{this.input}}
          {{on "input" this.updateInput}}
          {{on "keydown" this.onKeydown}}
        ></textarea>
        <button aria-label="Send message" disabled={{this.disabled}} type="submit">Send</button>
      </form>
    </main>
  </template>
}

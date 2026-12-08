// Generative UI showcase: an Ember original, not a port of an upstream example.
//
// A travel assistant whose answers stream several kinds of parts. `<MessageParts>` renders each with
// its own component (app/components/generative-ui/), typed with `PartSignature`:
//   reasoning        → a collapsible "Thought for Ns" block
//   tool-getWeather  → a weather card (skeleton → spinner → card with a 5-day forecast)
//   data-itinerary   → a checklist that fills in as the server rewrites the part in place
//   source-url       → favicon-style chips
//   text             → text with a blinking caret while it streams
//   tool-bookHotel   → an approval card (`addToolApprovalResponse`)
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import type { TOC } from '@ember/component/template-only';
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithApprovalResponses,
} from 'ai';
import { MessageParts, useChat, type PartComponents, type PartSignature } from 'ember-ai-sdk';
import type { GenerativeUIMessage } from '#server/routes/generative-ui.ts';
import WeatherCard from '../components/generative-ui/weather-card.gts';
import Itinerary from '../components/generative-ui/itinerary.gts';
import Reasoning from '../components/generative-ui/reasoning.gts';
import SourceChip from '../components/generative-ui/source-chip.gts';
import HotelApproval from '../components/generative-ui/hotel-approval.gts';
import Text from '../components/generative-ui/text.gts';

const UserText: TOC<PartSignature<GenerativeUIMessage, 'text'>> = <template>
  <div class="gx-user-text">{{@part.text}}</div>
</template>;

const assistantParts: PartComponents<GenerativeUIMessage> = {
  reasoning: Reasoning,
  'tool-getWeather': WeatherCard,
  'data-itinerary': Itinerary,
  'source-url': SourceChip,
  'tool-bookHotel': HotelApproval,
  text: Text,
};

const userParts: PartComponents<GenerativeUIMessage> = { text: UserText };

const SUGGESTIONS = [
  { icon: '🗺️', text: 'Plan a weekend in Berlin' },
  { icon: '☀️', text: "What's the weather in Tokyo?" },
  { icon: '🏨', text: 'Book me a hotel in Paris' },
];

const STATUS_LABELS: Record<string, string> = {
  ready: 'Ready',
  submitted: 'Thinking',
  streaming: 'Streaming',
  error: 'Error',
};

export default class GenerativeUIExample extends Component {
  @tracked input = '';

  chat = useChat<GenerativeUIMessage>(this, {
    transport: new DefaultChatTransport({ api: '/api/generative-ui' }),
    // after the user approves or denies the booking, send the answer back automatically
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });

  get busy() {
    return this.chat.status === 'submitted' || this.chat.status === 'streaming';
  }

  get statusLabel() {
    return STATUS_LABELS[this.chat.status] ?? this.chat.status;
  }

  /** Waiting for the first part of an answer: show typing dots in an assistant row. */
  get waiting() {
    return this.chat.status === 'submitted';
  }

  get cannotSend() {
    return this.busy || this.input.trim() === '';
  }

  send = (text: string) => {
    if (this.busy || text.trim() === '') return;
    void this.chat.sendMessage({ text });
  };

  submit = (event: SubmitEvent) => {
    event.preventDefault();
    this.send(this.input);
    this.input = '';
  };

  update = (event: Event) => {
    this.input = (event.target as HTMLInputElement).value;
  };

  stop = () => void this.chat.stop();

  reset = () => {
    void this.chat.stop();
    this.chat.messages = [];
  };

  partsFor = (role: string) => (role === 'user' ? userParts : assistantParts);

  <template>
    <div class="gx" data-testid="generative-ui">
      <header class="gx-header">
        <span class="gx-avatar gx-avatar--ai" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" fill="currentColor" /></svg>
        </span>
        <div class="gx-header__title">
          <b>Travel assistant</b>
          <span>Generative UI · scripted mock model</span>
        </div>
        <span class="gx-status gx-status--{{this.chat.status}}" data-testid="status">{{this.statusLabel}}</span>
        {{#if this.chat.messages.length}}
          <button type="button" class="gx-btn gx-btn--ghost gx-btn--sm" {{on "click" this.reset}}>New chat</button>
        {{/if}}
      </header>

      <div class="gx-scroll">
        <div class="gx-thread">
          {{#unless this.chat.messages.length}}
            <div class="gx-empty">
              <div class="gx-empty__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="28" height="28"><path d="M21 15.5v-2l-8-5V3.8a1.5 1.5 0 0 0-3 0v4.7l-8 5v2l8-2.5v5.2L8 19.5V21l3.5-1 3.5 1v-1.5L13 18.2V13z" fill="currentColor" /></svg>
              </div>
              <div class="gx-empty__title">Where to next?</div>
              <p>
                Every answer streams reasoning, tool calls, a data part and sources, and each part is
                rendered by its own Ember component. Pick a prompt below.
              </p>
            </div>
          {{/unless}}

          {{#each this.chat.messages key="id" as |message|}}
            <div class="gx-msg gx-msg--{{message.role}}" data-testid="message-{{message.role}}">
              {{#if (eq message.role "assistant")}}
                <span class="gx-avatar gx-avatar--ai" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="14" height="14"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" fill="currentColor" /></svg>
                </span>
              {{/if}}
              <div class="gx-body">
                <MessageParts
                  @message={{message}}
                  @components={{this.partsFor message.role}}
                  @chat={{this.chat}}
                />
              </div>
            </div>
          {{/each}}

          {{#if this.waiting}}
            <div class="gx-msg gx-msg--assistant" data-testid="typing">
              <span class="gx-avatar gx-avatar--ai" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="14" height="14"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" fill="currentColor" /></svg>
              </span>
              <div class="gx-typing"><i></i><i></i><i></i></div>
            </div>
          {{/if}}

          {{#if this.chat.error}}
            <div class="gx-card gx-error-card">Something went wrong: {{this.chat.error.message}}</div>
          {{/if}}
        </div>
      </div>

      <div class="gx-suggestions">
        {{#each SUGGESTIONS as |suggestion|}}
          <button
            type="button"
            class="gx-chip"
            disabled={{this.busy}}
            data-testid="try-prompt"
            {{on "click" (fn this.send suggestion.text)}}
          >
            <span aria-hidden="true">{{suggestion.icon}}</span>
            {{suggestion.text}}
          </button>
        {{/each}}
      </div>

      <form class="gx-composer" {{on "submit" this.submit}}>
        <input
          type="text"
          placeholder="Ask about weather, plans or hotels…"
          aria-label="Message"
          value={{this.input}}
          {{on "input" this.update}}
        />
        {{#if this.busy}}
          <button type="button" class="gx-send gx-send--stop" aria-label="Stop" {{on "click" this.stop}}>
            <svg viewBox="0 0 16 16" width="12" height="12"><rect x="3" y="3" width="10" height="10" rx="2" fill="currentColor" /></svg>
          </button>
        {{else}}
          <button type="submit" class="gx-send" aria-label="Send" disabled={{this.cannotSend}}>
            <svg viewBox="0 0 16 16" width="16" height="16"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>
        {{/if}}
      </form>
    </div>
  </template>
}

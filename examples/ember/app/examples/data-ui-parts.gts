// Port of examples/ai-e2e-next/app/chat/data-ui-parts/page.tsx
//
// Upstream renders a message's data-weather parts first and its text parts after them. Here one
// <MessageParts> renders both in message order, which is the same for this route (the weather tool
// writes its data parts before the model's answer).
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import type { TOC } from '@ember/component/template-only';
import { DefaultChatTransport, type FinishReason, type UIMessage } from 'ai';
import { z } from 'zod';
import { MessageParts, useChat, type PartComponents, type PartSignature } from 'ember-ai-sdk';
import ChatInput from '../components/chat-input.gts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = [
  'What is the weather in Berlin?',
  'What is the weather in Tokyo?',
];

const dataPartSchemas = {
  weather: z.object({
    city: z.string(),
    weather: z.string().optional(),
    status: z.enum(['loading', 'success']),
  }),
};

type MyMessage = UIMessage<
  never,
  { weather: z.infer<typeof dataPartSchemas.weather> }
>;

const WeatherPart: TOC<PartSignature<MyMessage, 'data-weather'>> = <template>
  <span class="weather-data" data-testid="data-weather">
    {{#if (eq @part.data.status "loading")}}
      Getting weather for <b>{{@part.data.city}}</b>...
    {{else if (eq @part.data.status "success")}}
      Weather in <b>{{@part.data.city}}</b>: <b>{{@part.data.weather}}</b>
    {{else}}
      Unknown weather state
    {{/if}}
  </span>
</template>;

const TextPart: TOC<PartSignature<MyMessage, 'text'>> = <template>
  <div class="text-part">{{@part.text}}</div>
</template>;

const toString = (value: unknown) => String(value);

const parts: PartComponents<MyMessage> = { 'data-weather': WeatherPart, text: TextPart };

export default class DataUIPartsExample extends Component {
  @tracked lastFinishReason: FinishReason | undefined = undefined;

  chat = useChat<MyMessage>(this, {
    transport: new DefaultChatTransport({
      api: '/api/chat/data-ui-parts',
    }),
    dataPartSchemas,
    onData: dataPart => {
      console.log('dataPart', JSON.stringify(dataPart, null, 2));
    },
    onFinish: ({ finishReason }) => {
      this.lastFinishReason = finishReason;
    },
  });

  send = (text: string) => void this.chat.sendMessage({ text });
  stop = () => void this.chat.stop();
  retry = () => void this.chat.regenerate();

  <template>
    <div class="e2e-chat">
      {{#each this.chat.messages key="id" as |message|}}
        <div class="message" data-testid="message-{{message.role}}">
          {{if (eq message.role "user") "User: " "AI: "}}
          <MessageParts @message={{message}} @components={{parts}} />
        </div>
      {{/each}}

      {{#if (eq this.chat.status "submitted")}}
        <div class="muted">
          <div>Loading...</div>
          <button type="button" class="outline" {{on "click" this.stop}}>Stop</button>
        </div>
      {{else if (eq this.chat.status "streaming")}}
        <div class="muted">
          <button type="button" class="outline" {{on "click" this.stop}}>Stop</button>
        </div>
      {{/if}}

      {{#if this.chat.error}}
        <div>
          <div class="error">{{this.chat.error.message}}</div>
          <button type="button" class="outline" {{on "click" this.retry}}>Retry</button>
        </div>
      {{/if}}

      {{#if this.chat.messages.length}}
        <div class="muted" data-testid="finish-reason">
          Finish reason: {{toString this.lastFinishReason}}
        </div>
      {{/if}}

      <ChatInput @status={{this.chat.status}} @onSubmit={{this.send}} @suggestions={{SUGGESTIONS}} />
    </div>
  </template>
}

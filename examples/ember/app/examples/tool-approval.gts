// Port of examples/ai-e2e-next/app/chat/tool-approval/page.tsx
import Component from '@glimmer/component';
import type { TOC } from '@ember/component/template-only';
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithApprovalResponses,
} from 'ai';
import { MessageParts, useChat, type PartComponents, type PartSignature } from 'ember-ai-sdk';
import ChatInput from '../components/chat-input.gts';
import WeatherWithApprovalView from '../components/tool/weather-with-approval-view.gts';
import type { OpenAIWeatherToolApprovalAgentUIMessage } from '#server/agent/openai/weather-tool-approval-agent.ts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = [
  'What is the weather in Berlin?',
  'What is the weather in San Francisco?',
  'What is the weather in New York?',
  'What is the weather in San Francisco, New York and Paris?',
];

const TextPart: TOC<PartSignature<OpenAIWeatherToolApprovalAgentUIMessage, 'text'>> = <template>
  <div class="text-part">{{@part.text}}</div>
</template>;

const parts: PartComponents<OpenAIWeatherToolApprovalAgentUIMessage> = {
  text: TextPart,
  'tool-weather': WeatherWithApprovalView,
};

export default class ToolApprovalExample extends Component {
  chat = useChat<OpenAIWeatherToolApprovalAgentUIMessage>(this, {
    transport: new DefaultChatTransport({ api: '/api/chat/tool-approval' }),
    sendAutomaticallyWhen:
      lastAssistantMessageIsCompleteWithApprovalResponses,
  });

  send = (text: string) => void this.chat.sendMessage({ text });

  <template>
    <div class="e2e-chat">
      <h1>Tool Approval Test</h1>

      {{#each this.chat.messages key="id" as |message|}}
        <div class="message" data-testid="message-{{message.role}}">
          <strong>{{if (eq message.role "user") "User: " "AI: "}}</strong>
          <MessageParts @message={{message}} @components={{parts}} @chat={{this.chat}} />
        </div>
      {{/each}}

      <ChatInput @status={{this.chat.status}} @onSubmit={{this.send}} @suggestions={{SUGGESTIONS}} />
    </div>
  </template>
}

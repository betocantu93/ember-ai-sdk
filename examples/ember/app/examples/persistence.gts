// Port of examples/ai-e2e-next/app/chat/persistence/[id]/chat.tsx
import Component from '@glimmer/component';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { MessageParts, useChat } from 'ember-ai-sdk';
import ChatInput from '../components/chat-input.gts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = [
  'Hi! Please remember this chat.',
  'Which message of this chat is this?',
];

export default class PersistenceChat extends Component<{
  Args: { id?: string | undefined; initialMessages?: UIMessage[] };
}> {
  chat = useChat(this, {
    id: this.args.id, // use the provided chatId
    messages: this.args.initialMessages,
    transport: new DefaultChatTransport({
      api: '/api/chat/persistence',
    }),
  });

  send = (text: string) => void this.chat.sendMessage({ text });

  <template>
    <div class="e2e-chat">
      {{#each this.chat.messages key="id" as |m|}}
        <div class="message" data-testid="message-{{m.role}}">
          {{! no components: text parts render as plain text, other parts render nothing }}
          {{if (eq m.role "user") "User: " "AI: "}}
          <MessageParts @message={{m}} />
        </div>
      {{/each}}

      <ChatInput @status={{this.chat.status}} @onSubmit={{this.send}} @suggestions={{SUGGESTIONS}} />
    </div>
  </template>
}

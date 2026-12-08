// Port of examples/ai-e2e-next/app/chat/human-in-the-loop/page.tsx
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import type { TOC } from '@ember/component/template-only';
import {
  DefaultChatTransport,
  getStaticToolName,
  isStaticToolUIPart,
} from 'ai';
import { MessageParts, useChat, type PartComponents, type PartSignature } from 'ember-ai-sdk';
import { tools } from '#server/routes/human-in-the-loop/tools.ts';
import {
  APPROVAL,
  getToolsRequiringConfirmation,
} from '#server/routes/human-in-the-loop/utils.ts';
import type { HumanInTheLoopUIMessage } from '#server/routes/human-in-the-loop/types.ts';
import Suggestions from '../components/suggestions.gts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = ['What is the weather in Berlin?', 'What is the time in Tokyo?'];

const toolsRequiringConfirmation = getToolsRequiringConfirmation(tools);

const json = (value: unknown) => JSON.stringify(value, null, 2);

const TextPart: TOC<PartSignature<HumanInTheLoopUIMessage, 'text'>> = <template>
  <div class="text-part">{{@part.text}}</div>
</template>;

/** Every static tool part: a confirmation prompt for tools without `execute`, else the call. */
class ToolPart extends Component<PartSignature<HumanInTheLoopUIMessage, 'tool'>> {
  get toolName() {
    return getStaticToolName(this.args.part);
  }

  get needsConfirmation() {
    return (
      toolsRequiringConfirmation.includes(this.toolName) &&
      this.args.part.state === 'input-available'
    );
  }

  respond = async (output: (typeof APPROVAL)[keyof typeof APPROVAL]) => {
    const chat = this.args.chat;
    if (!chat) return;
    await chat.addToolOutput({
      toolCallId: this.args.part.toolCallId,
      tool: this.toolName,
      output,
    });
    // trigger new message
    // can also use sendAutomaticallyWhen on useChat
    void chat.sendMessage();
  };

  <template>
    {{#if this.needsConfirmation}}
      <div data-testid="confirmation">
        Run <span class="code">{{this.toolName}}</span>
        with args: <br />
        <span class="code">{{json @part.input}}</span>
        <div class="row">
          <button type="button" {{on "click" (fn this.respond APPROVAL.YES)}}>Yes</button>
          <button type="button" class="danger" {{on "click" (fn this.respond APPROVAL.NO)}}>No</button>
        </div>
      </div>
    {{else}}
      <div>
        <div class="code" data-testid="tool-call">
          call{{if (eq @part.state "output-available") "ed" "ing"}}
          {{this.toolName}}
          {{#if @part.output}}
            <div>{{json @part.output}}</div>
          {{/if}}
        </div>
      </div>
    {{/if}}
  </template>
}

const parts: PartComponents<HumanInTheLoopUIMessage> = { text: TextPart, tool: ToolPart };

export default class HumanInTheLoopExample extends Component {
  @tracked input = '';

  chat = useChat<HumanInTheLoopUIMessage>(this, {
    transport: new DefaultChatTransport({
      api: '/api/chat/human-in-the-loop',
    }),
  });

  get pendingToolCallConfirmation() {
    return this.chat.messages.some(m =>
      m.parts?.some(
        part =>
          isStaticToolUIPart(part) &&
          part.state === 'input-available' &&
          toolsRequiringConfirmation.includes(getStaticToolName(part)),
      ),
    );
  }

  submit = (e: SubmitEvent) => {
    e.preventDefault();
    void this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  update = (e: Event) => {
    this.input = (e.target as HTMLInputElement).value;
  };

  get suggestionsDisabled() {
    return this.chat.status !== 'ready' || this.pendingToolCallConfirmation;
  }

  /** A suggestion chip: sends the prompt like the form does. */
  pick = (text: string) => void this.chat.sendMessage({ text });

  <template>
    <div class="e2e-chat">
      {{#each this.chat.messages key="id" as |m|}}
        <div class="message" data-testid="message-{{m.role}}">
          <strong>{{m.role}}: </strong>
          <MessageParts @message={{m}} @components={{parts}} @chat={{this.chat}} />
          <br />
        </div>
      {{/each}}

      <Suggestions @prompts={{SUGGESTIONS}} @onPick={{this.pick}} @disabled={{this.suggestionsDisabled}} />
      <form class="chat-input" {{on "submit" this.submit}}>
        <input
          disabled={{this.pendingToolCallConfirmation}}
          value={{this.input}}
          placeholder="Say something..."
          {{on "input" this.update}}
        />
      </form>
    </div>
  </template>
}

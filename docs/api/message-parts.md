# &lt;MessageParts&gt;

Renders `@message.parts` with the component registered for each part type: generative UI with
components, typed per tool and per data part. No upstream adapter has an equivalent; see
[Generative User Interfaces](/guide/generative-user-interfaces) for the guide.

## Import

```ts
import {
  MessageParts,
  type PartComponents,
  type PartSignature,
  type PartArgs,
  type PartComponent,
  type PartForKey,
  type PartOf,
  type MessagePartsSignature,
} from 'ember-ai-sdk';
// or, without the rest of the package:
import { MessageParts, type PartComponents } from 'ember-ai-sdk/message-parts';
```

## Usage

```gts
<MessageParts @message={{message}} @components={{parts}} @chat={{this.chat}} as |part index|>
  {{! optional: renders parts that have no component }}
</MessageParts>
```

## Signature

```ts
class MessageParts<UI_MESSAGE extends UIMessage = UIMessage> extends Component<
  MessagePartsSignature<UI_MESSAGE>
> {}

interface MessagePartsSignature<UI_MESSAGE extends UIMessage> {
  Args: {
    message: UI_MESSAGE;
    components?: PartComponents<UI_MESSAGE>;
    chat?: AbstractChat<UI_MESSAGE>;
  };
  Blocks: {
    default: [part: PartOf<UI_MESSAGE>, index: number];
  };
}
```

### Arguments

| Name | Type | Description |
| --- | --- | --- |
| `@message` | `UI_MESSAGE` | The message whose `parts` to render. |
| `@components` | `PartComponents<UI_MESSAGE>` | Components by part type. Optional. |
| `@chat` | `AbstractChat<UI_MESSAGE>` | Passed to every part component as `@chat`, for `addToolOutput`, `addToolApprovalResponse`, `sendMessage`. Optional. |

### Block

| Param | Type | Description |
| --- | --- | --- |
| `part` | `PartOf<UI_MESSAGE>` | A part that has no component. Not narrowed. |
| `index` | `number` | Its index in `message.parts`. |

### Lookup

For each part, in order:

1. `@components[part.type]`;
2. `@components.tool` for `tool-*` parts, `@components.data` for `data-*` parts;
3. `@components.default`;
4. the block, with `part` and `index`;
5. nothing, except `text` parts, which render their text.

Parts are iterated by identity: a streamed token re-renders only the field it changes, and a new part
mounts one component.

## Types

### `PartComponents<UI_MESSAGE>`

```ts
type PartComponents<UI_MESSAGE extends UIMessage = UIMessage> = {
  [TYPE in PartOf<UI_MESSAGE>['type']]?: PartComponent<UI_MESSAGE, Extract<PartOf<UI_MESSAGE>, { type: TYPE }>>;
} & {
  tool?: PartComponent<UI_MESSAGE, ToolPartOf<UI_MESSAGE>>;
  data?: PartComponent<UI_MESSAGE, DataPartOf<UI_MESSAGE>>;
  default?: PartComponent<UI_MESSAGE>;
};
```

Components keyed by part type. The keys are the part types of `UI_MESSAGE`:

| Key | Renders |
| --- | --- |
| `text` | `TextUIPart` |
| `reasoning` | `ReasoningUIPart` |
| `reasoning-file` | `ReasoningFileUIPart` |
| `file` | `FileUIPart` |
| `source-url`, `source-document` | `SourceUrlUIPart`, `SourceDocumentUIPart` |
| `step-start` | `StepStartUIPart` |
| `dynamic-tool` | `DynamicToolUIPart` |
| `tool-<name>` | the `ToolUIPart` of tool `<name>`, with typed `input` and `output` |
| `data-<name>` | the `DataUIPart` of data part `<name>`, with typed `data` |
| `tool` | fallback: any `tool-*` part |
| `data` | fallback: any `data-*` part |
| `default` | fallback: any part |

A key that is not a part type of `UI_MESSAGE`, or a component whose `@part` does not accept the part of
its key, is a type error.

### `PartSignature<UI_MESSAGE, KEY>`

```ts
interface PartSignature<
  UI_MESSAGE extends UIMessage = UIMessage,
  KEY extends PartOf<UI_MESSAGE>['type'] | 'tool' | 'data' | 'default' = 'default',
> {
  Args: PartArgs<UI_MESSAGE, PartForKey<UI_MESSAGE, KEY>>;
}
```

The signature of a component registered under `KEY`:

```gts
const WeatherCard: TOC<PartSignature<MyMessage, 'tool-getWeather'>> = <template>
  {{@part.input.city}}
</template>;

class Reasoning extends Component<PartSignature<MyMessage, 'reasoning'>> {
  <template>{{@part.text}}</template>
}
```

### `PartArgs<UI_MESSAGE, PART>`

| Name | Type | Description |
| --- | --- | --- |
| `part` | `PART` | The part, narrowed to the key it was registered under. Reactive: its fields update as it streams. |
| `message` | `UI_MESSAGE` | The message the part belongs to. |
| `index` | `number` | The index of the part in `message.parts`. |
| `chat` | `AbstractChat<UI_MESSAGE> \| undefined` | The chat passed to `<MessageParts @chat>`. |

### `PartComponent<UI_MESSAGE, PART>`

```ts
type PartComponent<UI_MESSAGE extends UIMessage, PART = PartOf<UI_MESSAGE>> = ComponentLike<{
  Args: PartArgs<UI_MESSAGE, PART>;
}>;
```

Any component (template-only or class) that accepts `PartArgs`.

### `PartForKey<UI_MESSAGE, KEY>`

The part a `PartComponents` key renders: `Extract<PartOf<UI_MESSAGE>, { type: KEY }>` for a part type, all
tool parts for `'tool'`, all data parts for `'data'`, every part for `'default'`.

### `PartOf<UI_MESSAGE>`

```ts
type PartOf<UI_MESSAGE extends UIMessage> = UI_MESSAGE['parts'][number];
```

The union of the parts of a message type.

## Example

```gts
import type { TOC } from '@ember/component/template-only';
import type { UIMessage } from 'ai';
import { MessageParts, type PartComponents, type PartSignature } from 'ember-ai-sdk';

type MyMessage = UIMessage<
  never,
  { weather: { city: string; temperature: number } },
  { getWeather: { input: { city: string }; output: { temperature: number } } }
>;

const Text: TOC<PartSignature<MyMessage, 'text'>> = <template><p>{{@part.text}}</p></template>;

const WeatherTool: TOC<PartSignature<MyMessage, 'tool-getWeather'>> = <template>
  <div data-state={{@part.state}}>
    {{@part.input.city}}
    {{#if @part.output}}{{@part.output.temperature}}°{{/if}}
  </div>
</template>;

const WeatherData: TOC<PartSignature<MyMessage, 'data-weather'>> = <template>
  <div>{{@part.data.city}}: {{@part.data.temperature}}°</div>
</template>;

const parts: PartComponents<MyMessage> = {
  text: Text,
  'tool-getWeather': WeatherTool,
  'data-weather': WeatherData,
};

<template>
  {{#each @chat.messages key="id" as |message|}}
    <MessageParts @message={{message}} @components={{parts}} @chat={{@chat}} as |part|>
      <small>{{part.type}}</small>
    </MessageParts>
  {{/each}}
</template>
```

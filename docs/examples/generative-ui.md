# Generative UI showcase

A travel assistant whose answers are more than text. One answer streams reasoning, two tool calls, a data
part that the server rewrites in place, sources, text and a tool call that waits for your approval.
`<MessageParts>` renders every part with its own component, each typed with
`PartSignature<GenerativeUIMessage, '<part type>'>`.

This example is an Ember original, not a port of an upstream example. Guide:
[Generative User Interfaces](/guide/generative-user-interfaces).

<EmberDemo name="generative-ui" height="600px" />

**Try it:** Click "Plan a weekend in Berlin", then approve the booking.

| Part | Component | What it shows |
| --- | --- | --- |
| `reasoning` | `Reasoning` | open while it streams, then folds into "Thought for 1s" |
| `tool-getWeather` | `WeatherCard` | a skeleton while the input streams (`input-streaming`), "Checking Berlin…" while the tool runs (`input-available`), then the card (`output-available`) |
| `data-itinerary` | `Itinerary` | the `planItinerary` tool writes the part with the same id after every step: the list grows, and each stop flips from `loading` to `done` |
| `source-url` | `SourceChip` | favicon-style chips (`sendSources: true`) |
| `text` | `Text` | a blinking caret while `@part.state` is `streaming` |
| `tool-bookHotel` | `HotelApproval` | `toolApproval: { bookHotel: 'user-approval' }` on the server; Approve / Deny call `@chat.addToolApprovalResponse`, and `sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses` sends the answer back |

## Page

<<< ../../examples/ember/app/examples/generative-ui.gts

## Part components

::: code-group

<<< ../../examples/ember/app/components/generative-ui/weather-card.gts

<<< ../../examples/ember/app/components/generative-ui/itinerary.gts

<<< ../../examples/ember/app/components/generative-ui/reasoning.gts

<<< ../../examples/ember/app/components/generative-ui/source-chip.gts

<<< ../../examples/ember/app/components/generative-ui/hotel-approval.gts

<<< ../../examples/ember/app/components/generative-ui/text.gts

<<< ../../examples/ember/app/components/generative-ui/weather-icon.gts

:::

The styles are the `gx-*` rules in [`examples/ember/app/styles.css`](https://github.com/betocantu93/ember-ai-sdk/blob/main/examples/ember/app/styles.css).

## Server route

`streamText` with three tools inside `createUIMessageStream`: `planItinerary` gets the stream's `writer`
and writes `data-itinerary` parts while it runs, and `writer.merge(result.toUIMessageStream({ sendReasoning:
true, sendSources: true }))` streams the model's parts. The model is a scripted mock model (`model(...)`),
so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/generative-ui.ts

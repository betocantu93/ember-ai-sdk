// Port of examples/sveltekit-openai/src/routes/api/structured-object/+server.ts
import { Output, createTextStreamResponse, streamText, toTextStream } from 'ai';
import { notificationSchema } from '../schemas/structured-object-schema.ts';
import { model } from '../model.ts';
import { route } from '../router.ts';
import type { MockScript } from '../mock-model.ts';
import { mockNotifications } from '../mock-notifications.ts';

// what the mock model does: streams 3 notifications about the context as JSON
const script: MockScript = ({ lastUserText }) => ({
  json: {
    notifications: mockNotifications(lastUserText, 3).map(({ name, message }) => ({ name, message })),
  },
});

route('POST', '/api/structured-object', async (request) => {
  const context = await request.json();

  const result = streamText({
    model: model('gpt-6-astra', script),
    output: Output.object({ schema: notificationSchema }),
    prompt: `Generate 3 notifications for a messages app in this context:` + context,
    onError: (error) => {
      console.error(error);
    },
  });

  return createTextStreamResponse({
    stream: toTextStream({ stream: result.stream }),
  });
});

// Port of examples/nuxt-openai/server/api/use-object.ts
import { createTextStreamResponse, Output, streamText, toTextStream } from 'ai';
import { notificationSchema } from '../schemas/notification-schema.ts';
import { model } from '../model.ts';
import { route } from '../router.ts';
import type { MockScript } from '../mock-model.ts';
import { mockNotifications } from '../mock-notifications.ts';

// what the mock model does: streams 5 notifications about the context as JSON
const script: MockScript = ({ lastUserText }) => ({
  json: { notifications: mockNotifications(lastUserText, 5) },
});

route('POST', '/api/use-object', async (request) => {
  const context = await request.json();

  const result = streamText({
    model: model('gpt-6-astra', script),
    prompt: `Generate 5 notifications for a messages app in this context: ${context}`,
    output: Output.object({ schema: notificationSchema }),
  });

  return createTextStreamResponse({
    stream: toTextStream({ stream: result.stream }),
  });
});

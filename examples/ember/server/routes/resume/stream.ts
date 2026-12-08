// Port of examples/ai-e2e-next/app/api/chat/resume/[id]/stream/route.ts
import { UI_MESSAGE_STREAM_HEADERS } from 'ai';
import { loadStreams } from '../../util/chat-store.ts';
import { createResumableStreamContext } from '../../util/resumable-stream.ts';
import { route } from '../../router.ts';

route('GET', '/api/chat/resume/:id/stream', async (request, { id }) => {
  if (!id) {
    return new Response('id is required', { status: 400 });
  }

  const streamIds = await loadStreams(id);

  if (!streamIds.length) {
    return new Response(null, { status: 204 });
  }

  const recentStreamId = streamIds.at(-1);

  if (!recentStreamId) {
    return new Response(null, { status: 204 });
  }

  const streamContext = createResumableStreamContext({
    waitUntil: null,
  });

  const resumedStream =
    await streamContext.resumeExistingStream(recentStreamId);

  if (!resumedStream) {
    return new Response(null, { status: 204 });
  }

  // the registry yields SSE strings; a Response body needs bytes
  return new Response(resumedStream.pipeThrough(new TextEncoderStream()), {
    headers: UI_MESSAGE_STREAM_HEADERS,
  });
});

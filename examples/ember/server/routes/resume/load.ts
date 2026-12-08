// Not an upstream route: upstream's `chat/resume/[id]/page.tsx` is a server component that calls
// `loadChat(id)` directly. The Ember page loads the stored messages through this route instead.
import { loadChat } from '../../util/chat-store.ts';
import { route } from '../../router.ts';

route('GET', '/api/chat/resume/:id', async (_request, { id }) => Response.json(await loadChat(id!)));

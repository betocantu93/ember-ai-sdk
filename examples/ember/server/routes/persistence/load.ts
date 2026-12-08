// Not an upstream route: upstream's `chat/persistence/[id]/page.tsx` is a server component that
// calls `loadChat(id)` directly. The Ember page loads the stored messages through this route.
import { loadChat } from '../../util/chat-store.ts';
import { route } from '../../router.ts';

route('GET', '/api/chat/persistence/:id', async (_request, { id }) => Response.json(await loadChat(id!)));

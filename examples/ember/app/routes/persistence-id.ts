// Port of examples/ai-e2e-next/app/chat/persistence/[id]/page.tsx: load the chat messages
import Route from '@ember/routing/route';
import type { UIMessage } from 'ai';

export default class PersistenceIdRoute extends Route {
  async model({ id }: { id: string }) {
    const response = await fetch(`/api/chat/persistence/${encodeURIComponent(id)}`);
    const messages = (await response.json()) as UIMessage[];
    return { id, messages };
  }
}

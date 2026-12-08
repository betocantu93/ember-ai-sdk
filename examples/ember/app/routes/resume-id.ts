// Port of examples/ai-e2e-next/app/chat/resume/[id]/page.tsx: load the stored messages, then resume
import Route from '@ember/routing/route';
import type { UIMessage } from 'ai';

export default class ResumeIdRoute extends Route {
  async model({ id }: { id: string }) {
    const response = await fetch(`/api/chat/resume/${encodeURIComponent(id)}`);
    const messages = (await response.json()) as UIMessage[];
    return { id, messages };
  }
}

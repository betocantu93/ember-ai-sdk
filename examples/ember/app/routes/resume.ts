// Port of examples/ai-e2e-next/app/chat/resume/page.tsx: a new chat id on every visit
import Route from '@ember/routing/route';
import { createIdGenerator } from 'ai';

const generateId = createIdGenerator({ size: 32 });

export default class ResumeRoute extends Route {
  model() {
    return { id: generateId() };
  }
}

// Every example API route. Importing a route module registers it.
import './routes/chat.ts';
import './routes/completion.ts';
import './routes/nuxt-completion.ts';
import './routes/use-object.ts';
import './routes/structured-object.ts';
import './routes/nuxt-chat.ts';
import './routes/use-chat-tools.ts';
import './routes/use-chat-request.ts';
// ai-e2e-next chat examples
import './routes/human-in-the-loop/route.ts';
import './routes/tool-approval.ts';
import './routes/resume/route.ts';
import './routes/resume/stream.ts';
import './routes/resume/load.ts';
import './routes/persistence/route.ts';
import './routes/persistence/load.ts';
import './routes/reasoning.ts';
import './routes/sources.ts';
import './routes/data-ui-parts.ts';
import './routes/dynamic-tools.ts';
import './routes/generative-ui.ts';

export { handle, listRoutes } from './router.ts';
export { configureProvider, isRealProvider } from './model.ts';
export { setMockChunkDelay } from './mock-model.ts';

/**
 * The examples: the generative UI showcase first, then the ports in the order of the parity table in
 * DESIGN.md. `route` is the Ember route name, `upstream` the example it ports (or why it has none).
 */
export interface ExampleInfo {
  route: string;
  path: string;
  title: string;
  upstream: string;
}

export const EXAMPLES: ExampleInfo[] = [
  { route: 'generative-ui', path: '/generative-ui', title: 'Generative UI showcase', upstream: 'none: an Ember original' },
  { route: 'chat', path: '/chat', title: 'Chat with tools', upstream: 'sveltekit-openai/src/routes/chat' },
  { route: 'chat-id', path: '/chat/:id', title: 'Chat by id', upstream: 'sveltekit-openai/src/routes/chat/[id]' },
  { route: 'nuxt-chat', path: '/nuxt-chat', title: 'Chat (nuxt)', upstream: 'nuxt-openai/pages/index.vue' },
  { route: 'completion', path: '/completion', title: 'Completion', upstream: 'sveltekit-openai/src/routes/completion' },
  { route: 'nuxt-completion', path: '/nuxt-completion', title: 'Completion (nuxt)', upstream: 'nuxt-openai/pages/completion' },
  { route: 'structured-object', path: '/structured-object', title: 'Structured object', upstream: 'sveltekit-openai/src/routes/structured-object' },
  { route: 'use-object', path: '/use-object', title: 'useObject', upstream: 'nuxt-openai/pages/use-object' },
  { route: 'use-chat-tools', path: '/use-chat-tools', title: 'useChat with tools', upstream: 'nuxt-openai/pages/use-chat-tools' },
  { route: 'use-chat-attachments', path: '/use-chat-attachments', title: 'useChat with attachments', upstream: 'nuxt-openai/pages/use-chat-attachments' },
  { route: 'use-chat-attachments-append', path: '/use-chat-attachments-append', title: 'useChat attachments (append)', upstream: 'nuxt-openai/pages/use-chat-attachments-append' },
  { route: 'use-chat-messages', path: '/use-chat-messages', title: 'useChat with initial messages', upstream: 'nuxt-openai/pages/use-chat-messages' },
  { route: 'use-chat-request', path: '/use-chat-request', title: 'useChat custom request', upstream: 'nuxt-openai/pages/use-chat-request' },
  { route: 'use-chat-throttle', path: '/use-chat-throttle', title: 'useChat with throttle', upstream: 'nuxt-openai/pages/use-chat-throttle' },
  { route: 'human-in-the-loop', path: '/human-in-the-loop', title: 'Human in the loop', upstream: 'ai-e2e-next/app/chat/human-in-the-loop' },
  { route: 'tool-approval', path: '/tool-approval', title: 'Tool approval', upstream: 'ai-e2e-next/app/chat/tool-approval' },
  { route: 'resume', path: '/resume', title: 'Resumable streams', upstream: 'ai-e2e-next/app/chat/resume' },
  { route: 'resume-id', path: '/resume/:id', title: 'Resumable streams by id', upstream: 'ai-e2e-next/app/chat/resume/[id]' },
  { route: 'persistence', path: '/persistence', title: 'Message persistence', upstream: 'ai-e2e-next/app/chat/persistence' },
  { route: 'persistence-id', path: '/persistence/:id', title: 'Message persistence by id', upstream: 'ai-e2e-next/app/chat/persistence/[id]' },
  { route: 'reasoning', path: '/reasoning', title: 'Reasoning', upstream: 'ai-e2e-next/app/chat/reasoning' },
  { route: 'sources', path: '/sources', title: 'Sources', upstream: 'ai-e2e-next/app/chat/sources' },
  { route: 'data-ui-parts', path: '/data-ui-parts', title: 'Data UI parts', upstream: 'ai-e2e-next/app/chat/data-ui-parts' },
  { route: 'dynamic-tools', path: '/dynamic-tools', title: 'Dynamic tools', upstream: 'ai-e2e-next/app/chat/dynamic-tools' },
];

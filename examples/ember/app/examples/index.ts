/**
 * The examples, in the order of the parity table in DESIGN.md. `route` is the Ember route name,
 * `upstream` the example it ports.
 */
export interface ExampleInfo {
  route: string;
  path: string;
  title: string;
  upstream: string;
}

export const EXAMPLES: ExampleInfo[] = [
  { route: 'chat', path: '/chat', title: 'Chat with tools', upstream: 'sveltekit-openai/src/routes/chat' },
  { route: 'chat-id', path: '/chat/:id', title: 'Chat by id', upstream: 'sveltekit-openai/src/routes/chat/[id]' },
];

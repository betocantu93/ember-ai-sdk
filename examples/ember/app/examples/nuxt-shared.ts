/** Helpers shared by the nuxt-openai chat examples. */
import { DefaultChatTransport, type UIMessage } from 'ai';

/**
 * Upstream's nuxt pages post to /api/chat (examples/nuxt-openai/server/api/chat.ts). Here
 * /api/chat is the sveltekit route with tools, so the nuxt route lives at /api/nuxt-chat.
 */
export const nuxtChatTransport = <UI_MESSAGE extends UIMessage = UIMessage>() =>
  new DefaultChatTransport<UI_MESSAGE>({ api: '/api/nuxt-chat' });

/** `message.parts.map(part => (part.type === 'text' ? part.text : '')).join('')` */
export const textOf = (message: UIMessage) =>
  message.parts.map((part) => (part.type === 'text' ? part.text : '')).join('');

/** `message.parts.filter(part => part.type === 'file')` */
export const filesOf = (message: UIMessage) => message.parts.filter((part) => part.type === 'file');

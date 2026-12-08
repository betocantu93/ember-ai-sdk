import { defineConfig } from 'vitepress';
import type { Plugin } from 'vite';
import { ember, extensions } from '@embroider/vite';
import { babel } from '@rollup/plugin-babel';

// GitHub Pages serves the site from /ember-ai-sdk/; local dev and preview use /.
const base = process.env.DOCS_BASE ?? '/';

/**
 * Vue owns `.md`/`.vue`; Ember compiles `.gjs`/`.gts` (the demos) and the addon's dist through
 * `@embroider/vite` and the Babel chain in `docs/babel.config.cjs` (same setup as examples/ember).
 * Babel skips VitePress, Vue and Markdown modules: they need none of the Ember transforms.
 *
 * Do not add `@glimmer/tracking` to docs/package.json: with it declared, the demos' imports resolve
 * to the npm package (1.x, with its own copy of `@glimmer/validator`) instead of ember-source's, and
 * `@tracked` fields in demos stop re-rendering. Undeclared, Embroider resolves it to ember-source.
 */
const notEmber = [
  /\.vue($|\?)/,
  /\.md($|\?)/,
  /[\\/]node_modules[\\/](\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?(vitepress|vue|@vue|@vueuse|shiki|@shikijs|@docsearch|minisearch|mark\.js|focus-trap|tabbable)[\\/]/,
];

/**
 * In `build`, Embroider's resolver always emits `@embroider/virtual/vendor.{js,css}` (classic-addon
 * vendor files, empty here). VitePress links the first CSS asset of the client bundle as the site
 * stylesheet, so the empty vendor.css would replace the theme's CSS. Nothing imports these files.
 */
function dropEmbroiderVirtualAssets(): Plugin {
  return {
    name: 'docs:drop-embroider-virtual-assets',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type === 'asset' && /(^|\/)embroider-virtual-/.test(fileName)) {
          delete bundle[fileName];
        }
      }
    },
  };
}

export default defineConfig({
  title: 'ember-ai-sdk',
  description: 'The AI SDK UI layer for Ember: chat, completion and structured objects with granular tracked state, and generative UI.',
  base,
  cleanUrls: true,
  lastUpdated: false,
  // local escape hatch while drafting; CI builds with dead-link checking on
  ignoreDeadLinks: process.env.DOCS_IGNORE_DEAD_LINKS === '1',
  head: [['link', { rel: 'icon', href: `${base}favicon.svg`, type: 'image/svg+xml' }]],
  // demo markup and prose mention double curly braces only inside code fences
  markdown: { theme: { light: 'github-light', dark: 'github-dark' } },

  themeConfig: {
    logo: '/favicon.svg',
    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'Examples', link: '/examples/' },
      { text: 'API', link: '/api/chat' },
      { text: 'AI SDK', link: 'https://ai-sdk.dev/docs/ai-sdk-ui' },
    ],
    socialLinks: [{ icon: 'github', link: 'https://github.com/betocantu93/ember-ai-sdk' }],
    sidebar: {
      '/examples/': [
        {
          text: 'Examples',
          items: [
            { text: 'Overview', link: '/examples/' },
            { text: 'Generative UI showcase', link: '/examples/generative-ui' },
            { text: 'Chat with tools', link: '/examples/chat' },
            { text: 'Chat by id', link: '/examples/chat-id' },
            { text: 'Chat (Nuxt)', link: '/examples/nuxt-chat' },
            { text: 'Completion', link: '/examples/completion' },
            { text: 'Completion (Nuxt)', link: '/examples/nuxt-completion' },
            { text: 'Structured object', link: '/examples/structured-object' },
            { text: 'useObject', link: '/examples/use-object' },
            { text: 'useChat with tools', link: '/examples/use-chat-tools' },
            { text: 'useChat with attachments', link: '/examples/use-chat-attachments' },
            { text: 'useChat attachments (append)', link: '/examples/use-chat-attachments-append' },
            { text: 'useChat with initial messages', link: '/examples/use-chat-messages' },
            { text: 'useChat custom request', link: '/examples/use-chat-request' },
            { text: 'useChat with throttle', link: '/examples/use-chat-throttle' },
            { text: 'Human in the loop', link: '/examples/human-in-the-loop' },
            { text: 'Tool approval', link: '/examples/tool-approval' },
            { text: 'Resumable streams', link: '/examples/resume' },
            { text: 'Message persistence', link: '/examples/persistence' },
            { text: 'Reasoning', link: '/examples/reasoning' },
            { text: 'Sources', link: '/examples/sources' },
            { text: 'Data UI parts', link: '/examples/data-ui-parts' },
            { text: 'Dynamic tools', link: '/examples/dynamic-tools' },
          ],
        },
      ],
      '/': [
        {
          text: 'Getting started',
          items: [
            { text: 'Getting started', link: '/guide/getting-started' },
            { text: 'Overview', link: '/guide/overview' },
          ],
        },
        {
          text: 'AI SDK UI',
          items: [
            { text: 'Chatbot', link: '/guide/chatbot' },
            { text: 'Chatbot Message Persistence', link: '/guide/chatbot-message-persistence' },
            { text: 'Chatbot Resume Streams', link: '/guide/chatbot-resume-streams' },
            { text: 'Chatbot Tool Usage', link: '/guide/chatbot-tool-usage' },
            { text: 'Generative User Interfaces', link: '/guide/generative-user-interfaces' },
            { text: 'Completion', link: '/guide/completion' },
            { text: 'Object Generation', link: '/guide/object-generation' },
            { text: 'Streaming Custom Data', link: '/guide/streaming-data' },
            { text: 'Error Handling', link: '/guide/error-handling' },
            { text: 'Transport', link: '/guide/transport' },
            { text: 'Reading UIMessage Streams', link: '/guide/reading-ui-message-streams' },
            { text: 'Message Metadata', link: '/guide/message-metadata' },
            { text: 'Stream Protocols', link: '/guide/stream-protocol' },
          ],
        },
        {
          text: 'Ember',
          items: [
            { text: 'Rendering performance', link: '/guide/performance' },
            { text: 'Testing', link: '/guide/testing' },
            { text: 'Differences from upstream', link: '/guide/differences' },
          ],
        },
        {
          text: 'API reference',
          items: [
            { text: 'Chat / useChat', link: '/api/chat' },
            { text: 'Completion / useCompletion', link: '/api/completion' },
            { text: 'StructuredObject / useObject', link: '/api/structured-object' },
            { text: '&lt;MessageParts&gt;', link: '/api/message-parts' },
            { text: 'createAIContext', link: '/api/context' },
          ],
        },
      ],
    },
    search: { provider: 'local' },
    outline: { level: [2, 3] },
    footer: {
      message: 'Apache-2.0 licensed. Built on the AI SDK (vercel/ai).',
    },
  },

  vite: {
    plugins: [
      ember(),
      babel({
        babelHelpers: 'inline',
        extensions,
        exclude: notEmber,
      }),
      dropEmbroiderVirtualAssets(),
    ],
    // ember() turns Vite's esbuild TypeScript transform off (Babel compiles Ember's TS so decorators
    // work). Turn it back on for the Vue side only: `<script lang="ts">` blocks and the theme's .ts.
    esbuild: {
      include: [/\.vue\?vue&.*lang\.ts$/, /[\\/]\.vitepress[\\/].*\.m?ts$/],
    },
    resolve: {
      // ember() replaces Vite's default extension list; keep Vue's.
      extensions: [...extensions, '.vue'],
    },
    build: {
      // ember() asks for terser in production builds; esbuild is what VitePress uses and needs no extra dep.
      minify: 'esbuild',
    },
    server: {
      port: 5173,
      // Rebuilds of the addon's dist/ (rollup --watch) should reach the dev server.
      watch: { ignored: ['!**/node_modules/ember-ai-sdk/**'] },
    },
  },
});

import { defineConfig } from 'vite';
import { extensions, ember } from '@embroider/vite';
import { babel } from '@rollup/plugin-babel';
import { mockApi } from './vite-plugin-mock-api.mjs';

export default defineConfig({
  // GitHub Pages serves the examples under a sub path
  base: process.env.EXAMPLES_BASE ?? '/',
  plugins: [ember(), babel({ babelHelpers: 'inline', extensions }), mockApi()],
  server: {
    // rebuilds of the addon's dist/ (rollup --watch) should reach the dev server
    watch: { ignored: ['!**/node_modules/ember-ai-sdk/**'] },
  },
});

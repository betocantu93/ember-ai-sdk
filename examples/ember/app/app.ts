import EmberApp from 'ember-strict-application-resolver';
import EmberRouter from '@ember/routing/router';
import { installMockApi } from '#server/browser.ts';
import { EXAMPLES } from './examples/index.ts';

// `vite dev` serves /api/* from server/ as middleware (see vite-plugin-mock-api.mjs);
// static builds answer it in the browser
if (!import.meta.env.DEV) installMockApi();

class Router extends EmberRouter {
  location = 'history';
  rootURL = import.meta.env.BASE_URL;
}

Router.map(function () {
  for (const example of EXAMPLES) {
    this.route(example.route, { path: example.path });
  }
});

export class App extends EmberApp {
  modules = {
    './router': Router,
    ...import.meta.glob('./routes/**/*', { eager: true }),
    ...import.meta.glob('./templates/**/*', { eager: true }),
  };
}

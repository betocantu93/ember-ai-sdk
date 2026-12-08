import Route from '@ember/routing/route';

export default class ChatIdRoute extends Route {
  model(params: { id: string }) {
    return params;
  }
}

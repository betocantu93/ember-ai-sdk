/**
 * Serve the example API in the browser: requests to `/api/*` are answered by the route handlers
 * in this folder instead of the network. Used by static builds (GitHub Pages) and the docs.
 */
import { handle } from './index.ts';

let installed = false;

export function installMockApi(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const networkFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input instanceof URL ? input.href : input, init);
    if (new URL(request.url).pathname.startsWith('/api/')) {
      const response = await handle(request);
      if (response) return response;
    }
    return networkFetch(input, init);
  };
}

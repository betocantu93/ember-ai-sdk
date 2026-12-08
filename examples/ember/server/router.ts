export type Handler = (request: Request, params: Record<string, string>) => Response | Promise<Response>;

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
}

const routes: Route[] = [];

/** Register an API route: `route('POST', '/api/chat/:id/stream', handler)`. */
export function route(method: string, path: string, handler: Handler): void {
  const keys: string[] = [];
  const pattern = new RegExp(
    '^' +
      path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:(\w+)/g, (_, key: string) => {
        keys.push(key);
        return '([^/]+)';
      }) +
      '$',
  );
  routes.push({ method, pattern, keys, handler });
}

/** Answer a request if an API route matches it. */
export async function handle(request: Request): Promise<Response | undefined> {
  const { pathname } = new URL(request.url);
  for (const { method, pattern, keys, handler } of routes) {
    const match = pattern.exec(pathname);
    if (match && (method === request.method || method === '*')) {
      const params = Object.fromEntries(keys.map((key, i) => [key, decodeURIComponent(match[i + 1]!)]));
      try {
        return await handler(request, params);
      } catch (error) {
        console.error(error);
        return new Response(error instanceof Error ? error.message : String(error), { status: 500 });
      }
    }
  }
  return undefined;
}

export function listRoutes(): string[] {
  return routes.map((r) => `${r.method} ${r.pattern.source}`);
}

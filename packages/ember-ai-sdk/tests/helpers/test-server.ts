/**
 * Browser port of `@ai-sdk/test-server` (used by the upstream adapter tests). Same API and
 * response kinds; instead of msw it replaces `globalThis.fetch` while a test runs, for the
 * registered URLs only.
 */
type JsonBodyType = unknown;

export type UrlResponse =
  | { type: 'json-value'; headers?: Record<string, string>; body: JsonBodyType }
  | {
      type: 'stream-chunks';
      headers?: Record<string, string>;
      chunks: Array<string>;
    }
  | {
      type: 'binary';
      headers?: Record<string, string>;
      body: ArrayBuffer | Uint8Array;
    }
  | { type: 'empty'; headers?: Record<string, string>; status?: number }
  | {
      type: 'error';
      headers?: Record<string, string>;
      status?: number;
      body?: string;
    }
  | {
      type: 'controlled-stream';
      headers?: Record<string, string>;
      controller: TestResponseController;
    }
  | undefined;

type UrlResponseParameter =
  | UrlResponse
  | UrlResponse[]
  | ((options: { callNumber: number }) => UrlResponse);

export type UrlHandler = { response: UrlResponseParameter };
export type UrlHandlers<
  URLS extends { [url: string]: { response?: UrlResponseParameter } },
> = {
  [url in keyof URLS]: UrlHandler;
};

export class TestServerCall {
  #request: Request;
  constructor(request: Request) {
    this.#request = request;
  }
  get requestBodyJson(): Promise<any> {
    return this.#request
      .clone()
      .text()
      .then((text) => JSON.parse(text) as unknown);
  }
  get requestBodyMultipart(): Promise<Record<string, any>> | null {
    return this.#request.headers
      .get('content-type')
      ?.startsWith('multipart/form-data')
      ? this.#request
          .clone()
          .formData()
          .then((formData) => {
            const entries: Record<string, any> = {};
            formData.forEach((value, key) => {
              entries[key] = value;
            });
            return entries;
          })
      : null;
  }
  get requestCredentials(): RequestCredentials {
    return this.#request.credentials;
  }
  get requestHeaders(): Record<string, string> {
    const headersObject: Record<string, string> = {};
    this.#request.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'user-agent') return;
      headersObject[key] = value;
    });
    return headersObject;
  }
  get requestUserAgent(): string | undefined {
    return this.#request.headers.get('user-agent') ?? undefined;
  }
  get requestUrlSearchParams(): URLSearchParams {
    return new URL(this.#request.url).searchParams;
  }
  get requestUrl(): string {
    return this.#request.url;
  }
  get requestMethod(): string {
    return this.#request.method;
  }
}

function convertArrayToReadableStream<T>(values: T[]): ReadableStream<T> {
  return new ReadableStream({
    start(controller) {
      try {
        for (const value of values) controller.enqueue(value);
      } finally {
        controller.close();
      }
    },
  });
}

const streamHeaders = {
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
  Connection: 'keep-alive',
};

function respond(response: UrlResponse, request: Request): Response {
  if (response === undefined) {
    return Response.json({ error: 'Not Found' }, { status: 404 });
  }
  switch (response.type) {
    case 'json-value':
      return Response.json(response.body, {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...response.headers },
      });
    case 'stream-chunks':
      return new Response(
        convertArrayToReadableStream(response.chunks).pipeThrough(
          new TextEncoderStream(),
        ),
        {
          status: 200,
          headers: { ...streamHeaders, ...response.headers },
        },
      );
    case 'controlled-stream':
      request.signal?.addEventListener('abort', () => {
        response.controller
          .error(new DOMException('Aborted', 'AbortError'))
          .catch(() => {});
      });
      return new Response(
        response.controller.stream.pipeThrough(new TextEncoderStream()),
        {
          status: 200,
          headers: { ...streamHeaders, ...response.headers },
        },
      );
    case 'binary':
      return new Response(response.body as BodyInit, {
        status: 200,
        headers: response.headers,
      });
    case 'error':
      return new Response(response.body ?? 'Error', {
        status: response.status ?? 500,
        headers: { 'Content-Type': 'text/plain', ...response.headers },
      });
    case 'empty':
      return new Response(null, { status: response.status ?? 200 });
    default:
      throw new Error(
        `Unknown response type: ${(response as { type: string }).type}`,
      );
  }
}

function routeKey(url: string): string[] {
  const parsed = new URL(url, globalThis.location?.href ?? 'http://localhost');
  return [parsed.href, parsed.origin + parsed.pathname, parsed.pathname];
}

export function createTestServer<
  URLS extends { [url: string]: { response?: UrlResponseParameter } },
>(routes: URLS) {
  const originalRoutes = Object.fromEntries(
    Object.entries(routes).map(([url, handler]) => [url, handler.response]),
  );
  let calls: TestServerCall[] = [];
  let originalFetch: typeof fetch | undefined;

  const lookup = new Map<string, keyof URLS>();
  for (const url of Object.keys(routes)) {
    for (const key of routeKey(url)) lookup.set(key, url);
  }

  const handle = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const request = new Request(
      input instanceof URL ? input.href : input,
      init,
    );
    const url = routeKey(request.url)
      .map((key) => lookup.get(key))
      .find((match) => match !== undefined);
    if (url === undefined) {
      return originalFetch!(input, init);
    }
    const handler = (routes as unknown as Record<string, UrlHandler>)[
      url as string
    ]!;
    const callNumber = calls.length;
    calls.push(new TestServerCall(request.clone()));
    const response =
      typeof handler.response === 'function'
        ? handler.response({ callNumber })
        : Array.isArray(handler.response)
          ? handler.response[callNumber]
          : handler.response;
    if (request.signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    return respond(response, request);
  };

  const start = () => {
    if (originalFetch !== undefined) return;
    originalFetch = globalThis.fetch;
    globalThis.fetch = handle;
  };
  const reset = () => {
    for (const [url, response] of Object.entries(originalRoutes)) {
      (routes as unknown as Record<string, UrlHandler>)[url]!.response =
        response;
    }
    calls = [];
  };
  const stop = () => {
    if (originalFetch !== undefined) {
      globalThis.fetch = originalFetch;
      originalFetch = undefined;
    }
  };

  return {
    urls: routes as unknown as UrlHandlers<URLS>,
    get calls() {
      return calls;
    },
    server: { start, stop, reset },
  };
}

export type TestServer = ReturnType<typeof createTestServer>;

/**
 * QUnit counterpart of `@ai-sdk/test-server/with-vitest`: start before each test, reset and stop
 * after it.
 */
export function setupTestServer(
  hooks: NestedHooks,
  server: { server: TestServer['server'] },
): void {
  hooks.beforeEach(() => server.server.start());
  hooks.afterEach(() => {
    server.server.stop();
    server.server.reset();
  });
}

export class TestResponseController {
  readonly #transformStream = new TransformStream<string, string>();
  readonly #writer = this.#transformStream.writable.getWriter();

  get stream(): ReadableStream<string> {
    return this.#transformStream.readable;
  }
  async write(chunk: string): Promise<void> {
    await this.#writer.write(chunk);
  }
  async error(error: Error): Promise<void> {
    await this.#writer.abort(error);
  }
  async close(): Promise<void> {
    await this.#writer.close();
  }
}

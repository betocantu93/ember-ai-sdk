/**
 * Serves the example API (server/) from the Vite dev server, so requests show in the network tab.
 * With OPENAI_API_KEY set, the routes use @ai-sdk/openai instead of the scripted mock model.
 */
import { Readable } from 'node:stream';

export function mockApi() {
  return {
    name: 'ember-ai-sdk-mock-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        try {
          const api = await server.ssrLoadModule('/server/index.ts');
          if (process.env.OPENAI_API_KEY && !api.isRealProvider()) {
            const { createOpenAI } = await import('@ai-sdk/openai');
            const openai = createOpenAI({ apiKey: process.env.OPENAI_API_KEY });
            const modelId = process.env.OPENAI_MODEL;
            api.configureProvider((id) => openai(modelId ?? id));
            server.config.logger.info('[mock-api] using OpenAI (OPENAI_API_KEY is set)');
          }
          const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : Readable.toWeb(req);
          const request = new Request(new URL(req.url, `http://${req.headers.host}`), {
            method: req.method,
            headers: req.headers,
            body,
            duplex: 'half',
          });
          const response = await api.handle(request);
          if (!response) return next();
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          if (!response.body) return res.end();
          const reader = response.body.getReader();
          req.on('close', () => reader.cancel().catch(() => {}));
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(value);
          }
          res.end();
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

/**
 * The model the example routes use. Without configuration it is the scripted mock. When the
 * routes run as Vite dev middleware and `OPENAI_API_KEY` is set, `configureProvider` installs a
 * real provider (never in the browser: the key would leak).
 */
import type { LanguageModel } from 'ai';
import { mockModel, type MockModelOptions, type MockScript } from './mock-model.ts';

type Provider = (modelId: string) => LanguageModel;

let provider: Provider | undefined;

export function configureProvider(next: Provider | undefined): void {
  provider = next;
}

export function isRealProvider(): boolean {
  return provider !== undefined;
}

/**
 * `model('gpt-4o', script)`: the upstream model id (used with a real provider) and the script the
 * mock follows otherwise.
 */
export function model(modelId: string, script: MockScript, options?: MockModelOptions): LanguageModel {
  return provider ? provider(modelId) : mockModel(script, options);
}

import { FixtureProvider } from './fixture.ts';
import { OpenAICompatibleProvider } from './openai-compatible.ts';
import type { LlmProvider } from './types.ts';

export * from './types.ts';
export { FixtureProvider } from './fixture.ts';
export { OpenAICompatibleProvider } from './openai-compatible.ts';

/**
 * Resolve a provider from the environment:
 *   LLM_PROVIDER=fixture  -> deterministic fixtures (tests/demo only)
 *   LLM_BASE_URL + LLM_API_KEY + LLM_MODEL -> OpenAI-compatible endpoint
 * Anything else returns null (no AI available; deterministic catalog only).
 */
export function resolveProvider(env: Record<string, string | undefined>, fixtureDir?: string): LlmProvider | null {
  if (env.LLM_PROVIDER === 'fixture') {
    return fixtureDir ? new FixtureProvider(fixtureDir) : null;
  }
  const baseUrl = env.LLM_BASE_URL;
  const apiKey = env.LLM_API_KEY;
  const model = env.LLM_MODEL;
  if (baseUrl && apiKey && model) {
    return new OpenAICompatibleProvider({ baseUrl, apiKey, model, name: env.LLM_PROVIDER ?? 'openai-compatible' });
  }
  return null;
}

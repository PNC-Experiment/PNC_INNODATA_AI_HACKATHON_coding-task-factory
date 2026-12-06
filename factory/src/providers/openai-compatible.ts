import { ProviderError, type LlmProvider, type LlmRequest, type LlmResponse } from './types.ts';

export interface OpenAICompatibleConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  name?: string;
}

/**
 * Minimal OpenAI-compatible chat-completions adapter.
 * The API key is only ever sent in the Authorization header; it is never
 * logged, echoed in errors, or written to reports.
 */
export class OpenAICompatibleProvider implements LlmProvider {
  name: string;
  model: string;
  available: boolean;
  simulated = false;
  private baseUrl: string;
  private apiKey: string;

  constructor(config: OpenAICompatibleConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.apiKey = config.apiKey;
    this.model = config.model;
    this.name = config.name ?? 'openai-compatible';
    this.available = Boolean(this.baseUrl && this.apiKey && this.model);
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    if (!this.available) throw new ProviderError('LLM provider is not configured', 'PROVIDER_UNAVAILABLE');
    const controller = AbortSignal.timeout(request.timeoutMs ?? 120_000);
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: request.temperature ?? 0.2,
          messages: [
            { role: 'system', content: request.system },
            { role: 'user', content: request.prompt },
          ],
          ...(request.json ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: controller,
      });
    } catch (error: any) {
      throw new ProviderError(`LLM request failed: ${error?.name === 'TimeoutError' ? 'timeout' : error.message}`, 'PROVIDER_NETWORK');
    }
    const bodyText = await response.text();
    if (!response.ok) {
      throw new ProviderError(`LLM provider returned HTTP ${response.status}: ${bodyText.slice(0, 300)}`, 'PROVIDER_HTTP');
    }
    let parsed: any;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      throw new ProviderError('LLM provider returned non-JSON response', 'PROVIDER_BAD_RESPONSE');
    }
    const text = parsed?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || text.length === 0) {
      throw new ProviderError('LLM provider returned no message content', 'PROVIDER_EMPTY');
    }
    return {
      text,
      provider: this.name,
      model: parsed?.model ?? this.model,
      simulated: false,
      usage: {
        promptTokens: parsed?.usage?.prompt_tokens,
        completionTokens: parsed?.usage?.completion_tokens,
      },
    };
  }
}

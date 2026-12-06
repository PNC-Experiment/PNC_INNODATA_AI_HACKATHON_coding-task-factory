export type AiRole =
  | 'repository-analysis'
  | 'task-generation'
  | 'reference-solution'
  | 'test-generation'
  | 'challenge-review';

export interface LlmRequest {
  role: AiRole;
  system: string;
  prompt: string;
  /** Ask the provider for a JSON object response when it supports it. */
  json?: boolean;
  temperature?: number;
  timeoutMs?: number;
}

export interface LlmResponse {
  text: string;
  provider: string;
  model: string | null;
  simulated: boolean;
  usage?: { promptTokens?: number; completionTokens?: number };
}

export interface LlmProvider {
  name: string;
  model: string | null;
  available: boolean;
  simulated: boolean;
  complete(request: LlmRequest): Promise<LlmResponse>;
}

export class ProviderError extends Error {
  code: string;
  constructor(message: string, code = 'PROVIDER_ERROR') {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
  }
}

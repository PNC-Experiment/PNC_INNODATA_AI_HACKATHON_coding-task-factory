import path from 'node:path';
import { exists, readJsonFile } from '../utils/fs.ts';
import { ProviderError, type LlmProvider, type LlmRequest, type LlmResponse } from './types.ts';

/**
 * Deterministic fixture-backed provider used by tests and offline demos.
 * Every response is explicitly marked `simulated: true` so fixture output is
 * never presented as evidence that a live model was used.
 */
export class FixtureProvider implements LlmProvider {
  name = 'fixture';
  model = 'fixture-model';
  available = true;
  simulated = true;
  private fixtureDir: string;
  private calls: LlmRequest[] = [];

  constructor(fixtureDir: string) {
    this.fixtureDir = fixtureDir;
  }

  get recordedCalls(): LlmRequest[] {
    return [...this.calls];
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    this.calls.push(request);
    const file = path.join(this.fixtureDir, `${request.role}.json`);
    if (!exists(file)) {
      throw new ProviderError(`No fixture for role '${request.role}' in ${this.fixtureDir}`, 'FIXTURE_MISSING');
    }
    const fixture = readJsonFile<{ text: string }>(file);
    return { text: fixture.text, provider: this.name, model: this.model, simulated: true };
  }
}

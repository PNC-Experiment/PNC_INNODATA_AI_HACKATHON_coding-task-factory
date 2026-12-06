/**
 * Typed error hierarchy. Exit codes are part of the CLI contract:
 *   0 success, 1 expectation/validation failure, 2 usage/config error,
 *   3 inconclusive/setup problem.
 */

export const EXIT = {
  SUCCESS: 0,
  FAILURE: 1,
  USAGE: 2,
  INCONCLUSIVE: 3,
} as const;

export class CtfError extends Error {
  code: string;
  exitCode: number;

  constructor(message: string, code = 'CTF_ERROR', exitCode: number = EXIT.USAGE) {
    super(message);
    this.name = 'CtfError';
    this.code = code;
    this.exitCode = exitCode;
  }
}

export class UsageError extends CtfError {
  constructor(message: string) {
    super(message, 'USAGE_ERROR', EXIT.USAGE);
    this.name = 'UsageError';
  }
}

export class ValidationError extends CtfError {
  constructor(message: string, code = 'VALIDATION_ERROR') {
    super(message, code, EXIT.FAILURE);
    this.name = 'ValidationError';
  }
}

export class InconclusiveError extends CtfError {
  constructor(message: string, code = 'INCONCLUSIVE') {
    super(message, code, EXIT.INCONCLUSIVE);
    this.name = 'InconclusiveError';
  }
}

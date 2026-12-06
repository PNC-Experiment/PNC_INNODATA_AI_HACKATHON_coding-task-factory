export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
  debug(message: string): void;
}

export interface LoggerOptions {
  verbose?: boolean;
  json?: boolean;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const out = options.stdout ?? ((text: string) => process.stdout.write(text));
  const err = options.stderr ?? ((text: string) => process.stderr.write(text));
  const emit = (stream: (text: string) => void, level: string, message: string): void => {
    if (options.json) {
      stream(JSON.stringify({ level, message, time: new Date().toISOString() }) + '\n');
    } else {
      stream(`[${level}] ${message}\n`);
    }
  };
  return {
    info: (message) => emit(out, 'info', message),
    warn: (message) => emit(err, 'warn', message),
    error: (message) => emit(err, 'error', message),
    debug: (message) => {
      if (options.verbose) emit(err, 'debug', message);
    },
  };
}

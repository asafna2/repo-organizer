// The only module allowed to touch the console (D35, ER-4). Development builds print;
// production builds stay silent and keep the newest entries in a ring buffer for diagnostics.
// Both keep and print a redacted copy of each message and context (log-redaction.ts).
import { redactContext, scrubText } from './log-redaction';
import { systemClock, type Clock } from './time/clock';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogContext = Readonly<Record<string, unknown>>;

export interface LogEntry {
  readonly level: LogLevel;
  readonly message: string;
  readonly timestamp: number;
  readonly context?: LogContext;
}

type LogMethod = (message: string, context?: LogContext) => void;

/** Where development output goes. The console satisfies it; tests pass spies. */
export type LogSink = Readonly<Record<LogLevel, LogMethod>>;

export interface Logger extends Readonly<Record<LogLevel, LogMethod>> {
  /** The newest entries, oldest first. The array is a snapshot and never changes. */
  readonly entries: () => readonly LogEntry[];
  readonly clear: () => void;
}

export interface LoggerOptions {
  /** Print to the sink only when true: `import.meta.env.DEV` for the shared logger. */
  readonly dev: boolean;
  readonly sink?: LogSink;
  readonly clock?: Clock;
  readonly capacity?: number;
}

export const LOG_CAPACITY = 200;

function makeEntry(
  level: LogLevel,
  message: string,
  timestamp: number,
  context?: LogContext,
): LogEntry {
  return context === undefined
    ? { level, message, timestamp }
    : { level, message, timestamp, context };
}

export function createLogger(options: LoggerOptions): Logger {
  const capacity = options.capacity ?? LOG_CAPACITY;
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new RangeError('The log capacity must be a positive integer.');
  }
  const clock = options.clock ?? systemClock;
  const sink = options.dev ? options.sink : undefined;
  let buffer: readonly LogEntry[] = [];

  const write =
    (level: LogLevel): LogMethod =>
    (rawMessage, rawContext) => {
      const message = scrubText(rawMessage);
      const context = rawContext === undefined ? undefined : redactContext(rawContext);
      const entry = makeEntry(level, message, clock.now(), context);
      buffer = [...buffer.slice(Math.max(0, buffer.length - capacity + 1)), entry];
      if (sink === undefined) {
        return;
      }
      if (context === undefined) {
        sink[level](message);
      } else {
        sink[level](message, context);
      }
    };

  return {
    debug: write('debug'),
    info: write('info'),
    warn: write('warn'),
    error: write('error'),
    entries: () => buffer,
    clear: () => {
      buffer = [];
    },
  };
}

export const logger: Logger = createLogger({
  dev: import.meta.env.DEV,
  // eslint-disable-next-line no-restricted-globals -- D35: the one place that names the console.
  sink: console,
});

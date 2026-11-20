type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error';

type LogMeta = Record<string, unknown>;

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  trace: 10,
  debug: 20,
  info: 30,
  warn: 40,
  error: 50,
};

const LEVEL_ORDER: LogLevel[] = ['trace', 'debug', 'info', 'warn', 'error'];

const SENSITIVE_KEY = /(password|passwd|secret|token|authorization|cookie|database[_-]?url|api[_-]?key|access[_-]?key|email|full[_-]?name|nombre|correo)/i;

const SENSITIVE_VALUE = /^(Bearer\s+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.|postgres(ql)?:\/\/)/i;

const SENSITIVE_ASSIGNMENT = /(password|passwd|secret|token|authorization|database_url|databaseurl|api[_-]?key)\s*[=:]\s*[^\s,;]+/gi;

function normalizeLevel(value: unknown): LogLevel {
  const candidate = typeof value === 'string' ? value.toLowerCase() : '';
  return LEVEL_ORDER.includes(candidate as LogLevel) ? candidate as LogLevel : 'info';
}

let currentLevel = normalizeLevel(process.env.LOG_LEVEL);

export function configureLogger(level: unknown) {
  currentLevel = normalizeLevel(level);
}

export function redact(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    if (SENSITIVE_VALUE.test(value.trim())) return '[REDACTED]';
    return value.replace(SENSITIVE_ASSIGNMENT, '[REDACTED]');
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redact(value.message),
      stack: value.stack ? redact(value.stack.split('\n').slice(0, 5).join('\n')) : undefined,
    };
  }

  if (value instanceof Date) return value.toISOString();

  if (typeof value !== 'object') return value;
  if (seen.has(value)) return '[CIRCULAR]';
  seen.add(value);

  if (Array.isArray(value)) return value.map((item) => redact(item, seen));

  return Object.entries(value).reduce<LogMeta>((acc, [key, item]) => {
    acc[key] = SENSITIVE_KEY.test(key) ? '[REDACTED]' : redact(item, seen);
    return acc;
  }, {});
}

function write(level: LogLevel, event: string, meta: LogMeta = {}) {
  if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[currentLevel]) return;

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...(redact(meta) as LogMeta),
  };

  process.stdout.write(`${JSON.stringify(entry)}\n`);
}

export const logger = {
  trace: (event: string, meta?: LogMeta) => write('trace', event, meta),
  debug: (event: string, meta?: LogMeta) => write('debug', event, meta),
  info: (event: string, meta?: LogMeta) => write('info', event, meta),
  warn: (event: string, meta?: LogMeta) => write('warn', event, meta),
  error: (event: string, meta?: LogMeta) => write('error', event, meta),
};

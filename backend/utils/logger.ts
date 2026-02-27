export type LogContext = Record<string, unknown>;

const format = (level: string, message: string, context?: LogContext) => {
  const payload = {
    ts: new Date().toISOString(),
    level,
    message,
    ...(context ? { context } : {}),
  };
  return JSON.stringify(payload);
};

export const logger = {
  info(message: string, context?: LogContext) {
    console.log(format('INFO', message, context));
  },
  warn(message: string, context?: LogContext) {
    console.warn(format('WARN', message, context));
  },
  error(message: string, context?: LogContext) {
    console.error(format('ERROR', message, context));
  },
};

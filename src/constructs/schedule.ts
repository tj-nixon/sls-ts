import type { FunctionConfig, LambdaConfig } from '../types.js';

export interface ScheduleOptions extends LambdaConfig {
  handler: string;
  rate?: string; // e.g., 'rate(5 minutes)', 'rate(1 hour)'
  cron?: string; // e.g., 'cron(0 12 * * ? *)'
  enabled?: boolean;
  input?: Record<string, unknown>;
}

export interface ScheduleResult {
  _type: 'schedule';
  options: ScheduleOptions;
}

export function schedule(options: ScheduleOptions): ScheduleResult {
  if (!options.rate && !options.cron) {
    throw new Error('schedule() requires either rate or cron');
  }
  return { _type: 'schedule', options };
}

export function generateScheduleFunction(
  name: string,
  options: ScheduleOptions
): Record<string, FunctionConfig> {
  const fnName = `${name}Scheduled`;
  const schedule = options.rate ?? options.cron!;

  return {
    [fnName]: {
      handler: options.handler,
      events: [
        {
          schedule: {
            rate: schedule,
            enabled: options.enabled ?? true,
            ...(options.input ? { input: options.input } : {}),
          },
        } as never,
      ],
      ...(options.timeout ? { timeout: options.timeout } : {}),
      ...(options.memorySize ? { memorySize: options.memorySize } : {}),
    },
  };
}

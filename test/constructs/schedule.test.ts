import { describe, it, expect } from 'vitest';
import { schedule, generateScheduleFunction } from '../../src/constructs/schedule.js';

describe('schedule', () => {
  it('creates a schedule result with rate', () => {
    const result = schedule({ handler: 'handler.handler', rate: 'rate(5 minutes)' });
    expect(result._type).toBe('schedule');
    expect(result.options.rate).toBe('rate(5 minutes)');
  });

  it('creates a schedule result with cron', () => {
    const result = schedule({ handler: 'handler.handler', cron: 'cron(0 12 * * ? *)' });
    expect(result.options.cron).toBe('cron(0 12 * * ? *)');
  });

  it('throws when neither rate nor cron provided', () => {
    expect(() => schedule({ handler: 'handler.handler' })).toThrow('requires either rate or cron');
  });

  it('includes input when provided', () => {
    const result = schedule({ handler: 'handler.handler', rate: 'rate(1 hour)', input: { key: 'value' } });
    expect(result.options.input).toEqual({ key: 'value' });
  });
});

describe('generateScheduleFunction', () => {
  it('generates scheduled function', () => {
    const functions = generateScheduleFunction('cleanup', { handler: 'src/handlers/cleanup.handler', rate: 'rate(1 day)' });
    expect(functions.cleanupScheduled).toBeDefined();
    expect(functions.cleanupScheduled.handler).toBe('src/handlers/cleanup.handler');
  });

  it('configures schedule event with rate', () => {
    const functions = generateScheduleFunction('cleanup', { handler: 'handler.handler', rate: 'rate(1 hour)' });
    const event = functions.cleanupScheduled.events[0] as { schedule: { rate: string } };
    expect(event.schedule.rate).toBe('rate(1 hour)');
  });

  it('configures schedule event with cron', () => {
    const functions = generateScheduleFunction('billing', { handler: 'handler.handler', cron: 'cron(0 0 1 * ? *)' });
    const event = functions.billingScheduled.events[0] as { schedule: { rate: string } };
    expect(event.schedule.rate).toBe('cron(0 0 1 * ? *)');
  });

  it('sets enabled to true by default', () => {
    const functions = generateScheduleFunction('cleanup', { handler: 'handler.handler', rate: 'rate(1 hour)' });
    const event = functions.cleanupScheduled.events[0] as { schedule: { enabled: boolean } };
    expect(event.schedule.enabled).toBe(true);
  });

  it('allows disabling schedule', () => {
    const functions = generateScheduleFunction('cleanup', { handler: 'handler.handler', rate: 'rate(1 hour)', enabled: false });
    const event = functions.cleanupScheduled.events[0] as { schedule: { enabled: boolean } };
    expect(event.schedule.enabled).toBe(false);
  });

  it('includes input when provided', () => {
    const functions = generateScheduleFunction('cleanup', { handler: 'handler.handler', rate: 'rate(1 hour)', input: { type: 'full' } });
    const event = functions.cleanupScheduled.events[0] as { schedule: { input: Record<string, string> } };
    expect(event.schedule.input).toEqual({ type: 'full' });
  });
});

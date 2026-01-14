import { describe, it, expect } from 'vitest';
import {
  eventBridge,
  generateEventBridgeFunction,
  generateEventBridgeResources,
  generateEventBridgeIamStatements,
} from '../../src/constructs/eventBridge.js';

describe('eventBridge', () => {
  it('creates an eventBridge result', () => {
    const result = eventBridge({
      handler: 'handler.handler',
      pattern: { source: ['my.app'] },
    });
    expect(result._type).toBe('eventBridge');
    expect(result.options.handler).toBe('handler.handler');
  });

  it('includes pattern', () => {
    const result = eventBridge({
      handler: 'handler.handler',
      pattern: { source: ['my.app'], 'detail-type': ['order.created'] },
    });
    expect(result.options.pattern.source).toEqual(['my.app']);
    expect(result.options.pattern['detail-type']).toEqual(['order.created']);
  });

  it('includes custom bus', () => {
    const result = eventBridge({
      handler: 'handler.handler',
      pattern: { source: ['my.app'] },
      bus: 'orders',
    });
    expect(result.options.bus).toBe('orders');
  });
});

describe('generateEventBridgeFunction', () => {
  it('generates handler function', () => {
    const functions = generateEventBridgeFunction('orderCreated', {
      handler: 'src/handlers/orderCreated.handler',
      pattern: { source: ['my.app'] },
    });
    expect(functions.orderCreatedHandler).toBeDefined();
    expect(functions.orderCreatedHandler.handler).toBe('src/handlers/orderCreated.handler');
  });

  it('configures eventBridge event', () => {
    const functions = generateEventBridgeFunction('orderCreated', {
      handler: 'handler.handler',
      pattern: { source: ['my.app'], 'detail-type': ['order.created'] },
    });
    const event = functions.orderCreatedHandler.events[0] as { eventBridge: { pattern: unknown } };
    expect(event.eventBridge.pattern).toEqual({
      source: ['my.app'],
      'detail-type': ['order.created'],
    });
  });

  it('includes custom bus in event', () => {
    const functions = generateEventBridgeFunction('orderCreated', {
      handler: 'handler.handler',
      pattern: { source: ['my.app'] },
      bus: 'orders',
    });
    const event = functions.orderCreatedHandler.events[0] as { eventBridge: { eventBus: string } };
    expect(event.eventBridge.eventBus).toBe('orders');
  });

  it('allows disabling rule', () => {
    const functions = generateEventBridgeFunction('orderCreated', {
      handler: 'handler.handler',
      pattern: { source: ['my.app'] },
      enabled: false,
    });
    const event = functions.orderCreatedHandler.events[0] as { eventBridge: { enabled: boolean } };
    expect(event.eventBridge.enabled).toBe(false);
  });
});

describe('generateEventBridgeResources', () => {
  it('returns empty for default bus', () => {
    const resources = generateEventBridgeResources({
      orderCreated: eventBridge({
        handler: 'handler.handler',
        pattern: { source: ['my.app'] },
      }),
    });
    expect(Object.keys(resources)).toHaveLength(0);
  });

  it('generates custom bus resource', () => {
    const resources = generateEventBridgeResources({
      orderCreated: eventBridge({
        handler: 'handler.handler',
        pattern: { source: ['my.app'] },
        bus: 'orders',
      }),
    });
    expect(resources.OrdersEventBus).toBeDefined();
    expect(resources.OrdersEventBus.Type).toBe('AWS::Events::EventBus');
  });

  it('deduplicates custom buses', () => {
    const resources = generateEventBridgeResources({
      orderCreated: eventBridge({
        handler: 'handler.handler',
        pattern: { source: ['my.app'] },
        bus: 'orders',
      }),
      orderUpdated: eventBridge({
        handler: 'handler.handler',
        pattern: { source: ['my.app'] },
        bus: 'orders',
      }),
    });
    expect(Object.keys(resources)).toHaveLength(1);
  });
});

describe('generateEventBridgeIamStatements', () => {
  it('returns empty array when no rules', () => {
    const statements = generateEventBridgeIamStatements({});
    expect(statements).toEqual([]);
  });

  it('generates PutEvents permission', () => {
    const statements = generateEventBridgeIamStatements({
      orderCreated: eventBridge({
        handler: 'handler.handler',
        pattern: { source: ['my.app'] },
      }),
    });
    expect(statements).toHaveLength(1);
    expect(statements[0].Action).toContain('events:PutEvents');
  });

  it('includes default bus ARN', () => {
    const statements = generateEventBridgeIamStatements({
      orderCreated: eventBridge({
        handler: 'handler.handler',
        pattern: { source: ['my.app'] },
      }),
    });
    const resource = statements[0].Resource as { 'Fn::Sub': string };
    expect(resource['Fn::Sub']).toContain('event-bus/default');
  });
});

import type { LambdaConfig } from '../types.js';

export interface EventPattern {
  source?: string[];
  'detail-type'?: string[];
  detail?: Record<string, unknown>;
}

export interface EventBridgeOptions extends LambdaConfig {
  handler: string;
  pattern: EventPattern;
  bus?: string;
  enabled?: boolean;
}

export interface EventBridgeResult {
  _type: 'eventBridge';
  options: EventBridgeOptions;
}

export function eventBridge(options: EventBridgeOptions): EventBridgeResult {
  return { _type: 'eventBridge', options };
}

function pascalCase(str: string): string {
  return str.replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase())
    .replace(/^./, c => c.toUpperCase());
}

export function generateEventBridgeFunction(
  name: string,
  options: EventBridgeOptions
): Record<string, { handler: string; events: unknown[] }> {
  const fnName = `${name}Handler`;
  const event: Record<string, unknown> = {
    pattern: options.pattern,
  };

  if (options.bus) {
    event.eventBus = options.bus;
  }

  if (options.enabled === false) {
    event.enabled = false;
  }

  return {
    [fnName]: {
      handler: options.handler,
      events: [{ eventBridge: event }],
      ...(options.timeout ? { timeout: options.timeout } : {}),
      ...(options.memorySize ? { memorySize: options.memorySize } : {}),
    },
  };
}

export function generateEventBridgeResources(
  buses: Record<string, EventBridgeResult>
): Record<string, unknown> {
  const resources: Record<string, unknown> = {};
  const customBuses = new Set<string>();

  // Collect custom bus names
  for (const rule of Object.values(buses)) {
    if (rule.options.bus && rule.options.bus !== 'default') {
      customBuses.add(rule.options.bus);
    }
  }

  // Generate custom bus resources
  for (const bus of customBuses) {
    const resourceName = `${pascalCase(bus)}EventBus`;
    resources[resourceName] = {
      Type: 'AWS::Events::EventBus',
      Properties: {
        Name: '${self:service}-' + bus + '-${sls:stage}',
      },
    };
  }

  return resources;
}

export function generateEventBridgeIamStatements(
  rules: Record<string, EventBridgeResult>
) {
  if (Object.keys(rules).length === 0) return [] as const;

  const buses = new Set<string>();
  for (const rule of Object.values(rules)) {
    buses.add(rule.options.bus || 'default');
  }

  const resources: Array<string | { 'Fn::Sub': string }> = [];
  for (const bus of buses) {
    if (bus === 'default') {
      resources.push({
        'Fn::Sub': 'arn:aws:events:${AWS::Region}:${AWS::AccountId}:event-bus/default',
      });
    } else {
      resources.push({
        'Fn::Sub': 'arn:aws:events:${AWS::Region}:${AWS::AccountId}:event-bus/${self:service}-' + bus + '-${sls:stage}',
      });
    }
  }

  return [
    {
      Effect: 'Allow' as const,
      Action: ['events:PutEvents'],
      Resource: resources.length === 1 ? resources[0] : resources,
    },
  ];
}

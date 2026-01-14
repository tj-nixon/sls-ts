import type { LambdaConfig } from '../types.js';

export type WebSocketHandler = string | ({ handler: string } & LambdaConfig);

export interface WebSocketOptions {
  routes: {
    $connect?: WebSocketHandler;
    $disconnect?: WebSocketHandler;
    $default?: WebSocketHandler;
    [route: string]: WebSocketHandler | undefined;
  };
}

export interface WebSocketResult {
  _type: 'websocket';
  options: WebSocketOptions;
}

export function websocket(options: WebSocketOptions): WebSocketResult {
  return { _type: 'websocket', options };
}

function pascalCase(str: string): string {
  return str.replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase())
    .replace(/^./, c => c.toUpperCase());
}

function routeToFunctionName(route: string): string {
  if (route === '$connect') return 'wsConnect';
  if (route === '$disconnect') return 'wsDisconnect';
  if (route === '$default') return 'wsDefault';
  return `ws${pascalCase(route)}`;
}

function routeToResourceName(route: string): string {
  if (route === '$connect') return 'Connect';
  if (route === '$disconnect') return 'Disconnect';
  if (route === '$default') return 'Default';
  return pascalCase(route);
}

function resolveHandler(config: WebSocketHandler): { handler: string; timeout?: number; memorySize?: number } {
  if (typeof config === 'string') return { handler: config };
  return config;
}

export function generateWebSocketFunctions(options: WebSocketOptions): Record<string, { handler: string; events: unknown[]; timeout?: number; memorySize?: number }> {
  const functions: Record<string, { handler: string; events: unknown[]; timeout?: number; memorySize?: number }> = {};

  for (const [route, handlerConfig] of Object.entries(options.routes)) {
    if (!handlerConfig) continue;
    const fnName = routeToFunctionName(route);
    const { handler, timeout, memorySize } = resolveHandler(handlerConfig);
    functions[fnName] = {
      handler,
      events: [{ websocket: { route } }],
      ...(timeout ? { timeout } : {}),
      ...(memorySize ? { memorySize } : {}),
    };
  }

  return functions;
}

export function generateWebSocketResources(): Record<string, unknown> {
  return {
    WebSocketApi: {
      Type: 'AWS::ApiGatewayV2::Api',
      Properties: {
        Name: '${self:service}-websocket-${sls:stage}',
        ProtocolType: 'WEBSOCKET',
        RouteSelectionExpression: '$request.body.action',
      },
    },
    WebSocketStage: {
      Type: 'AWS::ApiGatewayV2::Stage',
      Properties: {
        ApiId: { Ref: 'WebSocketApi' },
        StageName: '${sls:stage}',
        AutoDeploy: true,
      },
    },
  };
}

export function generateWebSocketOutputs(): Record<string, unknown> {
  return {
    WebSocketUrl: {
      Value: {
        'Fn::Sub': 'wss://${WebSocketApi}.execute-api.${AWS::Region}.amazonaws.com/${sls:stage}',
      },
    },
  };
}

export function generateWebSocketEnv(): Record<string, unknown> {
  return {
    WEBSOCKET_API_ID: { Ref: 'WebSocketApi' },
    WEBSOCKET_ENDPOINT: {
      'Fn::Sub': 'https://${WebSocketApi}.execute-api.${AWS::Region}.amazonaws.com/${sls:stage}',
    },
  };
}

export function generateWebSocketIamStatements() {
  return [
    {
      Effect: 'Allow' as const,
      Action: ['execute-api:ManageConnections'],
      Resource: {
        'Fn::Sub': 'arn:aws:execute-api:${AWS::Region}:${AWS::AccountId}:${WebSocketApi}/*',
      },
    },
  ];
}

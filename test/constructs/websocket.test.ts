import { describe, it, expect } from 'vitest';
import {
  websocket,
  generateWebSocketFunctions,
  generateWebSocketResources,
  generateWebSocketOutputs,
  generateWebSocketEnv,
  generateWebSocketIamStatements,
} from '../../src/constructs/websocket.js';

describe('websocket', () => {
  it('creates a websocket result', () => {
    const result = websocket({
      routes: { $connect: 'handler.connect' },
    });
    expect(result._type).toBe('websocket');
    expect(result.options.routes.$connect).toBe('handler.connect');
  });
});

describe('generateWebSocketFunctions', () => {
  it('generates connect function', () => {
    const functions = generateWebSocketFunctions({
      routes: { $connect: 'src/handlers/connect.handler' },
    });
    expect(functions.wsConnect).toBeDefined();
    expect(functions.wsConnect.handler).toBe('src/handlers/connect.handler');
  });

  it('generates disconnect function', () => {
    const functions = generateWebSocketFunctions({
      routes: { $disconnect: 'src/handlers/disconnect.handler' },
    });
    expect(functions.wsDisconnect).toBeDefined();
  });

  it('generates default function', () => {
    const functions = generateWebSocketFunctions({
      routes: { $default: 'src/handlers/default.handler' },
    });
    expect(functions.wsDefault).toBeDefined();
  });

  it('generates custom route functions', () => {
    const functions = generateWebSocketFunctions({
      routes: { sendMessage: 'src/handlers/sendMessage.handler' },
    });
    expect(functions.wsSendMessage).toBeDefined();
  });

  it('configures websocket event', () => {
    const functions = generateWebSocketFunctions({
      routes: { $connect: 'handler.connect' },
    });
    const event = functions.wsConnect.events[0] as { websocket: { route: string } };
    expect(event.websocket.route).toBe('$connect');
  });

  it('skips undefined handlers', () => {
    const functions = generateWebSocketFunctions({
      routes: { $connect: 'handler.connect', $disconnect: undefined },
    });
    expect(functions.wsConnect).toBeDefined();
    expect(functions.wsDisconnect).toBeUndefined();
  });
});

describe('generateWebSocketResources', () => {
  it('generates WebSocket API resource', () => {
    const resources = generateWebSocketResources();
    expect(resources.WebSocketApi).toBeDefined();
    expect(resources.WebSocketApi.Type).toBe('AWS::ApiGatewayV2::Api');
    expect(resources.WebSocketApi.Properties.ProtocolType).toBe('WEBSOCKET');
  });

  it('generates WebSocket Stage resource', () => {
    const resources = generateWebSocketResources();
    expect(resources.WebSocketStage).toBeDefined();
    expect(resources.WebSocketStage.Type).toBe('AWS::ApiGatewayV2::Stage');
  });
});

describe('generateWebSocketOutputs', () => {
  it('generates WebSocket URL output', () => {
    const outputs = generateWebSocketOutputs();
    expect(outputs.WebSocketUrl).toBeDefined();
  });
});

describe('generateWebSocketEnv', () => {
  it('generates WEBSOCKET_API_ID env var', () => {
    const env = generateWebSocketEnv();
    expect(env.WEBSOCKET_API_ID).toEqual({ Ref: 'WebSocketApi' });
  });

  it('generates WEBSOCKET_ENDPOINT env var', () => {
    const env = generateWebSocketEnv();
    expect(env.WEBSOCKET_ENDPOINT).toBeDefined();
  });
});

describe('generateWebSocketIamStatements', () => {
  it('generates ManageConnections permission', () => {
    const statements = generateWebSocketIamStatements();
    expect(statements).toHaveLength(1);
    expect(statements[0].Action).toContain('execute-api:ManageConnections');
  });
});

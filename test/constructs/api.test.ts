import { describe, it, expect } from 'vitest';
import { api, generateApiFunctions, generateApiPlugins, generateApiCustom, generateApiDomainResources } from '../../src/constructs/api.js';
import type { ApiOptions } from '../../src/types.js';

describe('api Lambda config', () => {
  it('applies default timeout to all routes', () => {
    const options: ApiOptions = {
      routes: { 'GET /users': 'handler.getUsers' },
      defaults: { timeout: 30 },
    };
    const functions = generateApiFunctions(options, false);
    expect((functions.get_users as Record<string, unknown>).timeout).toBe(30);
  });

  it('applies route-level timeout override', () => {
    const options: ApiOptions = {
      routes: { 'GET /users': { handler: 'handler.getUsers', timeout: 60 } },
      defaults: { timeout: 30 },
    };
    const functions = generateApiFunctions(options, false);
    expect((functions.get_users as Record<string, unknown>).timeout).toBe(60);
  });

  it('applies memorySize to routes', () => {
    const options: ApiOptions = {
      routes: { 'GET /users': { handler: 'handler.getUsers', memorySize: 2048 } },
    };
    const functions = generateApiFunctions(options, false);
    expect((functions.get_users as Record<string, unknown>).memorySize).toBe(2048);
  });
});

describe('api', () => {
  it('creates an api result', () => {
    const result = api({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
    });
    expect(result._type).toBe('api');
    expect(result.options.routes).toEqual({ 'GET /users': 'src/handlers/getUsers.handler' });
  });

  it('includes authorizer when specified', () => {
    const result = api({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
      authorizer: 'cognito',
    });
    expect(result.options.authorizer).toBe('cognito');
  });

  it('includes domain config when provided', () => {
    const result = api({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
      domain: {
        domain: 'api.example.com',
        certificateArn: 'arn:aws:acm:us-east-1:123:certificate/abc',
      },
    });
    expect(result.options.domain?.domain).toBe('api.example.com');
  });
});

describe('generateApiFunctions', () => {
  it('generates function for each route', () => {
    const functions = generateApiFunctions({
      routes: {
        'GET /users': 'src/handlers/getUsers.handler',
        'POST /users': 'src/handlers/createUser.handler',
      },
    }, false);
    
    expect(Object.keys(functions)).toHaveLength(2);
    expect(functions.get_users).toBeDefined();
    expect(functions.post_users).toBeDefined();
  });

  it('sets correct handler path', () => {
    const functions = generateApiFunctions({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
    }, false);
    
    expect(functions.get_users.handler).toBe('src/handlers/getUsers.handler');
  });

  it('generates correct HTTP event', () => {
    const functions = generateApiFunctions({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
    }, false);
    
    const event = functions.get_users.events[0];
    expect(event.httpApi?.path).toBe('/users');
    expect(event.httpApi?.method).toBe('get');
  });

  it('handles nested paths', () => {
    const functions = generateApiFunctions({
      routes: { 'GET /users/{id}/posts': 'src/handlers/getUserPosts.handler' },
    }, false);
    
    expect(functions.get_users_id_posts).toBeDefined();
    expect(functions.get_users_id_posts.events[0].httpApi?.path).toBe('/users/{id}/posts');
  });

  it('adds cognito authorizer when enabled with auth', () => {
    const functions = generateApiFunctions({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
      authorizer: 'cognito',
    }, true);
    
    expect(functions.get_users.events[0].httpApi?.authorizer).toEqual({ name: 'cognito' });
  });

  it('does not add authorizer without auth config', () => {
    const functions = generateApiFunctions({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
      authorizer: 'cognito',
    }, false);
    
    expect(functions.get_users.events[0].httpApi?.authorizer).toBeUndefined();
  });

  it('handles root path', () => {
    const functions = generateApiFunctions({
      routes: { 'GET /': 'src/handlers/root.handler' },
    }, false);
    
    expect(functions.get_root).toBeDefined();
    expect(functions.get_root.events[0].httpApi?.path).toBe('/');
  });
});

describe('generateApiPlugins', () => {
  it('returns serverless-offline plugin', () => {
    const plugins = generateApiPlugins();
    expect(plugins).toContain('serverless-offline');
  });
});

describe('generateApiCustom', () => {
  it('generates serverless-offline configuration', () => {
    const custom = generateApiCustom();
    expect(custom['serverless-offline']).toEqual({
      httpPort: 3001,
      lambdaPort: 3002,
    });
  });
});

describe('generateApiDomainResources', () => {
  it('returns empty object when no domain configured', () => {
    const resources = generateApiDomainResources({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
    });
    expect(resources).toEqual({});
  });

  it('generates API Gateway domain name resource', () => {
    const resources = generateApiDomainResources({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
      domain: {
        domain: 'api.example.com',
        certificateArn: 'arn:aws:acm:us-east-1:123:certificate/abc',
      },
    });
    
    expect(resources.ApiDomainName).toBeDefined();
    expect(resources.ApiDomainName.Type).toBe('AWS::ApiGatewayV2::DomainName');
    expect(resources.ApiDomainName.Properties.DomainName).toBe('api.example.com');
  });

  it('generates API mapping resource', () => {
    const resources = generateApiDomainResources({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
      domain: {
        domain: 'api.example.com',
        certificateArn: 'arn:aws:acm:us-east-1:123:certificate/abc',
      },
    });
    
    expect(resources.ApiMapping).toBeDefined();
    expect(resources.ApiMapping.Type).toBe('AWS::ApiGatewayV2::ApiMapping');
    expect(resources.ApiMapping.DependsOn).toContain('ApiDomainName');
  });

  it('creates Route53 record when hostedZoneId provided', () => {
    const resources = generateApiDomainResources({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
      domain: {
        domain: 'api.example.com',
        certificateArn: 'arn:aws:acm:us-east-1:123:certificate/abc',
        hostedZoneId: 'Z123ABC',
      },
    });
    
    expect(resources.ApiDnsRecord).toBeDefined();
    expect(resources.ApiDnsRecord.Type).toBe('AWS::Route53::RecordSet');
    expect(resources.ApiDnsRecord.Properties.HostedZoneId).toBe('Z123ABC');
  });

  it('does not create Route53 record without hostedZoneId', () => {
    const resources = generateApiDomainResources({
      routes: { 'GET /users': 'src/handlers/getUsers.handler' },
      domain: {
        domain: 'api.example.com',
        certificateArn: 'arn:aws:acm:us-east-1:123:certificate/abc',
      },
    });
    
    expect(resources.ApiDnsRecord).toBeUndefined();
  });
});

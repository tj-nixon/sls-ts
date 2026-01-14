import { describe, it, expect } from 'vitest';
import { defineConfig, generate, resolveConfig } from '../src/generator.js';
import { staticSite } from '../src/constructs/staticSite.js';
import { api } from '../src/constructs/api.js';
import { dynamoTable } from '../src/constructs/dynamoTable.js';
import { cognitoAuth } from '../src/constructs/cognitoAuth.js';
import { ssm } from '../src/ssm.js';
import { parse } from 'yaml';

describe('defineConfig', () => {
  it('returns static config as-is', () => {
    const config = { app: 'my-app' };
    const result = defineConfig(config);
    expect(result).toEqual(config);
  });

  it('returns function config as-is', () => {
    const configFn = (stage: string) => ({ app: `my-app-${stage}` });
    const result = defineConfig(configFn);
    expect(result).toBe(configFn);
  });
});

describe('resolveConfig', () => {
  it('returns static config unchanged', () => {
    const config = { app: 'my-app' };
    const result = resolveConfig(config, 'prod');
    expect(result).toEqual(config);
  });

  it('calls function config with stage', () => {
    const configFn = (stage: string) => ({ app: `my-app-${stage}` });
    const result = resolveConfig(configFn, 'prod');
    expect(result.app).toBe('my-app-prod');
  });
});

describe('generate', () => {
  it('generates valid YAML', () => {
    const config = { app: 'my-app' };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed).toBeDefined();
  });

  it('sets service name from app', () => {
    const config = { app: 'my-app' };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.service).toBe('my-app');
  });

  it('sets framework version to 3', () => {
    const config = { app: 'my-app' };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.frameworkVersion).toBe('3');
  });

  it('sets AWS provider with nodejs20.x runtime', () => {
    const config = { app: 'my-app' };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.provider.name).toBe('aws');
    expect(parsed.provider.runtime).toBe('nodejs20.x');
  });

  it('includes user-defined environment variables', () => {
    const config = {
      app: 'my-app',
      env: { NODE_ENV: 'production', LOG_LEVEL: 'info' },
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.provider.environment.NODE_ENV).toBe('production');
    expect(parsed.provider.environment.LOG_LEVEL).toBe('info');
  });

  it('resolves SSM references in environment', () => {
    const config = {
      app: 'my-app',
      env: { API_KEY: ssm('/myapp/prod/api-key') },
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.provider.environment.API_KEY).toBe('${ssm:/myapp/prod/api-key~true}');
  });

  it('generates Cognito resources when auth configured', () => {
    const config = {
      app: 'my-app',
      auth: cognitoAuth({ emailLogin: true }),
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.resources.Resources.UserPool).toBeDefined();
    expect(parsed.resources.Resources.UserPoolClient).toBeDefined();
  });

  it('adds Cognito environment variables when auth configured', () => {
    const config = {
      app: 'my-app',
      auth: cognitoAuth({ emailLogin: true }),
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.provider.environment.USER_POOL_ID).toBeDefined();
    expect(parsed.provider.environment.USER_POOL_CLIENT_ID).toBeDefined();
  });

  it('generates DynamoDB table resources', () => {
    const config = {
      app: 'my-app',
      tables: { users: dynamoTable({ pk: 'userId' }) },
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.resources.Resources.UsersTable).toBeDefined();
    expect(parsed.resources.Resources.UsersTable.Type).toBe('AWS::DynamoDB::Table');
  });

  it('adds DynamoDB IAM statements', () => {
    const config = {
      app: 'my-app',
      tables: { users: dynamoTable({ pk: 'userId' }) },
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.provider.iam.role.statements).toHaveLength(1);
    expect(parsed.provider.iam.role.statements[0].Action).toContain('dynamodb:GetItem');
  });

  it('adds table environment variables', () => {
    const config = {
      app: 'my-app',
      tables: { users: dynamoTable({ pk: 'userId' }) },
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.provider.environment.USERS_TABLE).toBeDefined();
  });

  it('generates Lambda functions for API routes', () => {
    const config = {
      app: 'my-app',
      api: api({
        routes: {
          'GET /users': 'src/handlers/getUsers.handler',
          'POST /users': 'src/handlers/createUser.handler',
        },
      }),
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.functions.get_users).toBeDefined();
    expect(parsed.functions.post_users).toBeDefined();
  });

  it('includes serverless-offline plugin for API', () => {
    const config = {
      app: 'my-app',
      api: api({ routes: { 'GET /users': 'src/handlers/getUsers.handler' } }),
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.plugins).toContain('serverless-offline');
  });

  it('configures HTTP API authorizer when auth + cognito authorizer', () => {
    const config = {
      app: 'my-app',
      auth: cognitoAuth({ emailLogin: true }),
      api: api({
        routes: { 'GET /users': 'src/handlers/getUsers.handler' },
        authorizer: 'cognito',
      }),
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.provider.httpApi.authorizers.cognito).toBeDefined();
  });

  it('generates static site resources', () => {
    const config = {
      app: 'my-app',
      sites: { web: staticSite({ path: 'apps/web', buildOutput: '.dist' }) },
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.resources.Resources.WebBucket).toBeDefined();
    expect(parsed.resources.Resources.WebDistribution).toBeDefined();
  });

  it('includes s3-sync and cloudfront-invalidate plugins for sites', () => {
    const config = {
      app: 'my-app',
      sites: { web: staticSite({ path: 'apps/web', buildOutput: '.dist' }) },
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.plugins).toContain('serverless-s3-sync');
    expect(parsed.plugins).toContain('serverless-cloudfront-invalidate');
  });

  it('deduplicates plugins', () => {
    const config = {
      app: 'my-app',
      api: api({ routes: { 'GET /': 'src/handler.handler' } }),
      sites: {
        web: staticSite({ path: 'apps/web', buildOutput: '.dist' }),
        admin: staticSite({ path: 'apps/admin', buildOutput: '.dist' }),
      },
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    const s3SyncCount = parsed.plugins.filter((p: string) => p === 'serverless-s3-sync').length;
    expect(s3SyncCount).toBe(1);
  });

  it('generates API domain resources when configured', () => {
    const config = {
      app: 'my-app',
      api: api({
        routes: { 'GET /users': 'src/handlers/getUsers.handler' },
        domain: {
          domain: 'api.example.com',
          certificateArn: 'arn:aws:acm:us-east-1:123:certificate/abc',
        },
      }),
    };
    const yaml = generate(config);
    const parsed = parse(yaml);
    expect(parsed.resources.Resources.ApiDomainName).toBeDefined();
    expect(parsed.resources.Resources.ApiMapping).toBeDefined();
  });

  it('handles full config with all features', () => {
    const config = {
      app: 'full-app',
      env: { NODE_ENV: 'production' },
      auth: cognitoAuth({ emailLogin: true }),
      tables: { users: dynamoTable({ pk: 'userId', sk: 'createdAt' }) },
      api: api({
        routes: { 'GET /users': 'src/handlers/getUsers.handler' },
        authorizer: 'cognito',
      }),
      sites: { web: staticSite({ path: 'apps/web', buildOutput: '.dist' }) },
    };
    
    const yaml = generate(config);
    const parsed = parse(yaml);
    
    expect(parsed.service).toBe('full-app');
    expect(parsed.resources.Resources.UserPool).toBeDefined();
    expect(parsed.resources.Resources.UsersTable).toBeDefined();
    expect(parsed.resources.Resources.WebBucket).toBeDefined();
    expect(parsed.functions.get_users).toBeDefined();
  });

  it('places outputs under resources.Outputs not resources.Resources', () => {
    const config = {
      app: 'my-app',
      auth: { type: 'cognito' as const, options: {} },
      sites: {
        web: { type: 'static' as const, options: { path: './dist' } },
      },
    };
    const yaml = generate(config);
    const parsed = parse(yaml);

    // Outputs should be under Outputs, not Resources
    expect(parsed.resources.Outputs).toBeDefined();
    expect(parsed.resources.Outputs.UserPoolId).toBeDefined();
    expect(parsed.resources.Outputs.UserPoolId.Value).toBeDefined();
    expect(parsed.resources.Outputs.WebBucketName).toBeDefined();
    expect(parsed.resources.Outputs.WebDistributionUrl).toBeDefined();

    // Resources should not contain outputs
    expect(parsed.resources.Resources.UserPoolId).toBeUndefined();
    expect(parsed.resources.Resources.WebBucketName).toBeUndefined();
  });
});

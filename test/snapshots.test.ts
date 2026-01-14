import { describe, it, expect } from 'vitest';
import { generate } from '../src/generator.js';
import { staticSite } from '../src/constructs/staticSite.js';
import { api } from '../src/constructs/api.js';
import { dynamoTable } from '../src/constructs/dynamoTable.js';
import { cognitoAuth } from '../src/constructs/cognitoAuth.js';
import { ssm } from '../src/ssm.js';

describe('snapshot tests', () => {
  it('generates expected output for minimal config', () => {
    const yaml = generate({ app: 'minimal-app' });
    expect(yaml).toMatchSnapshot();
  });

  it('generates expected output for API-only config', () => {
    const yaml = generate({
      app: 'api-app',
      api: api({
        routes: {
          'GET /users': 'src/handlers/getUsers.handler',
          'POST /users': 'src/handlers/createUser.handler',
          'GET /users/{id}': 'src/handlers/getUser.handler',
        },
        cors: true,
      }),
    });
    expect(yaml).toMatchSnapshot();
  });

  it('generates expected output for static site config', () => {
    const yaml = generate({
      app: 'static-app',
      sites: {
        web: staticSite({ path: 'apps/web', buildOutput: '.dist' }),
      },
    });
    expect(yaml).toMatchSnapshot();
  });

  it('generates expected output for DynamoDB config', () => {
    const yaml = generate({
      app: 'dynamo-app',
      tables: {
        users: dynamoTable({
          pk: 'userId',
          sk: 'createdAt',
          gsi: [{ pk: 'email', name: 'EmailIndex' }],
        }),
      },
    });
    expect(yaml).toMatchSnapshot();
  });

  it('generates expected output for auth config', () => {
    const yaml = generate({
      app: 'auth-app',
      auth: cognitoAuth({
        emailLogin: true,
        passwordPolicy: { minLength: 12, requireSymbols: true },
      }),
    });
    expect(yaml).toMatchSnapshot();
  });

  it('generates expected output for full-featured config', () => {
    const yaml = generate({
      app: 'full-app',
      env: {
        NODE_ENV: 'production',
        LOG_LEVEL: 'info',
        API_KEY: ssm('/full-app/prod/api-key'),
      },
      auth: cognitoAuth({ emailLogin: true }),
      tables: {
        users: dynamoTable({
          pk: 'userId',
          sk: 'createdAt',
          gsi: [{ pk: 'email', name: 'EmailIndex' }],
          localSeed: './seed/users.json',
        }),
        posts: dynamoTable({ pk: 'postId' }),
      },
      api: api({
        routes: {
          'GET /users': 'src/handlers/getUsers.handler',
          'POST /users': 'src/handlers/createUser.handler',
          'GET /posts': 'src/handlers/getPosts.handler',
        },
        authorizer: 'cognito',
        cors: true,
      }),
      sites: {
        web: staticSite({ path: 'apps/web', buildOutput: '.dist' }),
        admin: staticSite({ path: 'apps/admin', buildOutput: '.dist' }),
      },
    });
    expect(yaml).toMatchSnapshot();
  });

  it('generates expected output with custom domains', () => {
    const yaml = generate({
      app: 'domain-app',
      api: api({
        routes: { 'GET /health': 'src/handlers/health.handler' },
        domain: {
          domain: 'api.example.com',
          certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/abc',
          hostedZoneId: 'Z1234567890ABC',
        },
      }),
      sites: {
        web: staticSite({
          path: 'apps/web',
          buildOutput: '.dist',
          domain: {
            domain: 'www.example.com',
            certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/xyz',
            hostedZoneId: 'Z1234567890ABC',
          },
        }),
      },
    });
    expect(yaml).toMatchSnapshot();
  });
});

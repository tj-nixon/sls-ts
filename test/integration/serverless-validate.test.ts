import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { existsSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { execSync } from 'node:child_process';
import { generate } from '../../src/generator.js';
import { api } from '../../src/constructs/api.js';
import { dynamoTable } from '../../src/constructs/dynamoTable.js';
import { cognitoAuth } from '../../src/constructs/cognitoAuth.js';
import { ssm } from '../../src/ssm.js';

/**
 * Integration tests that validate generated YAML against oss-sls
 * (the maintained fork of Serverless Framework v3)
 * 
 * These tests run `serverless print` and `serverless package` to ensure
 * the generated CloudFormation is valid.
 * 
 * Note: Static site tests are skipped because they require additional plugins
 * (serverless-s3-sync, serverless-cloudfront-invalidate) that aren't installed.
 */

const TEST_DIR = resolve(process.cwd(), 'test-integration-output');
const NODE_MODULES = resolve(process.cwd(), 'node_modules');

function runServerless(args: string, cwd: string): string {
  try {
    return execSync(`npx osls ${args}`, {
      cwd,
      encoding: 'utf-8',
      stdio: 'pipe',
      env: { 
        ...process.env, 
        SLS_TELEMETRY_DISABLED: '1',
        NODE_PATH: NODE_MODULES,
      },
    });
  } catch (e: unknown) {
    const err = e as { stdout?: string; stderr?: string; message: string };
    console.error('Serverless error:', err.stderr || err.stdout || err.message);
    throw new Error(`Serverless command failed: ${err.stderr || err.message}`);
  }
}

function setupTestProject(name: string, yaml: string): string {
  const projectDir = resolve(TEST_DIR, name);
  mkdirSync(projectDir, { recursive: true });
  writeFileSync(resolve(projectDir, 'serverless.yml'), yaml);
  
  // Create a dummy handler for Lambda functions
  writeFileSync(resolve(projectDir, 'handler.js'), `
    module.exports.handler = async (event) => {
      return { statusCode: 200, body: 'ok' };
    };
  `);
  
  // Symlink node_modules so plugins are available
  const nmLink = resolve(projectDir, 'node_modules');
  if (!existsSync(nmLink)) {
    execSync(`ln -s ${NODE_MODULES} ${nmLink}`, { cwd: projectDir });
  }
  
  return projectDir;
}

describe('oss-sls (Serverless Framework) validation', () => {
  beforeAll(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterAll(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  describe('serverless print - validates YAML syntax', () => {
    it('validates minimal config', () => {
      const yaml = generate({ app: 'minimal-test' });
      const projectDir = setupTestProject('minimal', yaml);
      
      const output = runServerless('print', projectDir);
      expect(output).toContain('service: minimal-test');
      expect(output).toContain('provider:');
      expect(output).toContain('name: aws');
    });

    it('validates API config with routes', () => {
      const yaml = generate({
        app: 'api-test',
        api: api({
          routes: {
            'GET /users': 'handler.handler',
            'POST /users': 'handler.handler',
            'GET /users/{id}': 'handler.handler',
          },
          cors: true,
        }),
      });
      const projectDir = setupTestProject('api', yaml);
      
      const output = runServerless('print', projectDir);
      expect(output).toContain('service: api-test');
      expect(output).toContain('functions:');
      expect(output).toContain('get_users:');
      expect(output).toContain('post_users:');
      expect(output).toContain('httpApi:');
    });

    it('validates DynamoDB table config', () => {
      const yaml = generate({
        app: 'dynamo-test',
        tables: {
          users: dynamoTable({
            pk: 'userId',
            sk: 'createdAt',
            gsi: [{ pk: 'email', name: 'EmailIndex' }],
          }),
        },
      });
      const projectDir = setupTestProject('dynamo', yaml);
      
      const output = runServerless('print', projectDir);
      expect(output).toContain('service: dynamo-test');
      expect(output).toContain('UsersTable:');
      expect(output).toContain('AWS::DynamoDB::Table');
      expect(output).toContain('EmailIndex');
    });

    it('validates Cognito auth config', () => {
      const yaml = generate({
        app: 'auth-test',
        auth: cognitoAuth({
          emailLogin: true,
          passwordPolicy: { minLength: 12, requireSymbols: true },
        }),
      });
      const projectDir = setupTestProject('auth', yaml);
      
      const output = runServerless('print', projectDir);
      expect(output).toContain('service: auth-test');
      expect(output).toContain('UserPool:');
      expect(output).toContain('AWS::Cognito::UserPool');
      expect(output).toContain('UserPoolClient:');
    });

    it('validates API with Cognito authorizer', () => {
      const yaml = generate({
        app: 'auth-api-test',
        auth: cognitoAuth({ emailLogin: true }),
        api: api({
          routes: { 'GET /protected': 'handler.handler' },
          authorizer: 'cognito',
        }),
      });
      const projectDir = setupTestProject('auth-api', yaml);
      
      const output = runServerless('print', projectDir);
      expect(output).toContain('authorizers:');
      expect(output).toContain('cognito:');
      expect(output).toContain('type: jwt');
    });

    it('validates SSM parameter syntax (skipped - requires AWS creds)', () => {
      // SSM variables require AWS credentials to resolve at print time
      // We just verify the YAML syntax is correct
      const yaml = generate({
        app: 'ssm-test',
        env: {
          API_KEY: ssm('/test/api-key'),
          CONFIG: ssm('/test/config', false),
        },
        api: api({ routes: { 'GET /': 'handler.handler' } }),
      });
      
      // Verify SSM syntax is correct in generated YAML
      expect(yaml).toContain('API_KEY: ${ssm:/test/api-key~true}');
      expect(yaml).toContain('CONFIG: ${ssm:/test/config}');
    });

    it('validates multiple tables', () => {
      const yaml = generate({
        app: 'multi-table-test',
        tables: {
          users: dynamoTable({ pk: 'userId' }),
          posts: dynamoTable({ pk: 'postId', sk: 'createdAt' }),
          comments: dynamoTable({ 
            pk: 'commentId',
            gsi: [{ pk: 'postId', name: 'PostIndex' }],
          }),
        },
      });
      const projectDir = setupTestProject('multi-table', yaml);
      
      const output = runServerless('print', projectDir);
      expect(output).toContain('UsersTable:');
      expect(output).toContain('PostsTable:');
      expect(output).toContain('CommentsTable:');
    });

    it('validates API custom domain config', () => {
      const yaml = generate({
        app: 'domain-test',
        api: api({
          routes: { 'GET /': 'handler.handler' },
          domain: {
            domain: 'api.example.com',
            certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/abc',
            hostedZoneId: 'Z123456789',
          },
        }),
      });
      const projectDir = setupTestProject('domain', yaml);
      
      const output = runServerless('print', projectDir);
      expect(output).toContain('ApiDomainName:');
      expect(output).toContain('AWS::ApiGatewayV2::DomainName');
      expect(output).toContain('ApiMapping:');
    });
  });

  describe('serverless package - validates CloudFormation generation', () => {
    it('packages minimal config', () => {
      const yaml = generate({ app: 'pkg-minimal' });
      const projectDir = setupTestProject('pkg-minimal', yaml);
      
      runServerless('package --stage test', projectDir);
      expect(existsSync(resolve(projectDir, '.serverless'))).toBe(true);
      expect(existsSync(resolve(projectDir, '.serverless/cloudformation-template-update-stack.json'))).toBe(true);
    });

    it('packages API with Lambda functions', () => {
      const yaml = generate({
        app: 'pkg-api',
        api: api({
          routes: { 
            'GET /health': 'handler.handler',
            'POST /data': 'handler.handler',
          },
        }),
      });
      const projectDir = setupTestProject('pkg-api', yaml);
      
      runServerless('package --stage test', projectDir);
      expect(existsSync(resolve(projectDir, '.serverless'))).toBe(true);
    });

    it('packages full stack (API + DynamoDB + Cognito)', () => {
      const yaml = generate({
        app: 'pkg-full',
        auth: cognitoAuth({ emailLogin: true }),
        tables: {
          users: dynamoTable({ pk: 'userId' }),
        },
        api: api({
          routes: { 'GET /users': 'handler.handler' },
          authorizer: 'cognito',
        }),
      });
      const projectDir = setupTestProject('pkg-full', yaml);
      
      runServerless('package --stage test', projectDir);
      
      // Verify CloudFormation template was generated
      const cfnPath = resolve(projectDir, '.serverless/cloudformation-template-update-stack.json');
      expect(existsSync(cfnPath)).toBe(true);
      
      // Parse and verify resources exist
      const cfn = JSON.parse(require('fs').readFileSync(cfnPath, 'utf-8'));
      expect(cfn.Resources).toBeDefined();
      expect(Object.keys(cfn.Resources).some(k => k.includes('UserPool'))).toBe(true);
      expect(Object.keys(cfn.Resources).some(k => k.includes('UsersTable'))).toBe(true);
    });
  });
});

import { describe, it, expect } from 'vitest';
import { generate } from '../src/generator.js';
import { staticSite } from '../src/constructs/staticSite.js';
import { api } from '../src/constructs/api.js';
import { dynamoTable } from '../src/constructs/dynamoTable.js';
import { cognitoAuth } from '../src/constructs/cognitoAuth.js';
import { parse } from 'yaml';

describe('edge cases', () => {
  describe('minimal config', () => {
    it('generates valid YAML with only app name', () => {
      const yaml = generate({ app: 'minimal-app' });
      const parsed = parse(yaml);
      
      expect(parsed.service).toBe('minimal-app');
      expect(parsed.provider.name).toBe('aws');
      expect(parsed.plugins).toBeUndefined();
      expect(parsed.functions).toBeUndefined();
      expect(parsed.resources).toBeUndefined();
    });
  });

  describe('empty collections', () => {
    it('handles empty tables object', () => {
      const yaml = generate({ app: 'test', tables: {} });
      const parsed = parse(yaml);
      
      expect(parsed.provider.iam).toBeUndefined();
      expect(parsed.resources).toBeUndefined();
    });

    it('handles empty sites object', () => {
      const yaml = generate({ app: 'test', sites: {} });
      const parsed = parse(yaml);
      
      // Empty sites still adds plugins but no resources
      expect(parsed.resources).toBeUndefined();
    });

    it('handles empty env object', () => {
      const yaml = generate({ app: 'test', env: {} });
      const parsed = parse(yaml);
      
      expect(parsed.provider.environment).toBeUndefined();
    });
  });

  describe('special characters in names', () => {
    it('handles app name with hyphens', () => {
      const yaml = generate({ app: 'my-cool-app' });
      const parsed = parse(yaml);
      expect(parsed.service).toBe('my-cool-app');
    });

    it('handles table name with numbers', () => {
      const yaml = generate({
        app: 'test',
        tables: { users2024: dynamoTable({ pk: 'id' }) },
      });
      const parsed = parse(yaml);
      expect(parsed.resources.Resources.Users2024Table).toBeDefined();
    });
  });

  describe('route parsing edge cases', () => {
    it('handles route with multiple path params', () => {
      const yaml = generate({
        app: 'test',
        api: api({
          routes: {
            'GET /users/{userId}/posts/{postId}': 'handler.handler',
          },
        }),
      });
      const parsed = parse(yaml);
      expect(parsed.functions.get_users_userId_posts_postId).toBeDefined();
    });

    it('handles route with hyphenated path segments', () => {
      const yaml = generate({
        app: 'test',
        api: api({
          routes: {
            'GET /api-v2/health-check': 'handler.handler',
          },
        }),
      });
      const parsed = parse(yaml);
      expect(parsed.functions.get_api_v2_health_check).toBeDefined();
    });

    it('handles all HTTP methods', () => {
      const yaml = generate({
        app: 'test',
        api: api({
          routes: {
            'GET /resource': 'handler.get',
            'POST /resource': 'handler.post',
            'PUT /resource': 'handler.put',
            'PATCH /resource': 'handler.patch',
            'DELETE /resource': 'handler.delete',
          },
        }),
      });
      const parsed = parse(yaml);
      
      expect(parsed.functions.get_resource).toBeDefined();
      expect(parsed.functions.post_resource).toBeDefined();
      expect(parsed.functions.put_resource).toBeDefined();
      expect(parsed.functions.patch_resource).toBeDefined();
      expect(parsed.functions.delete_resource).toBeDefined();
    });
  });

  describe('GSI edge cases', () => {
    it('handles multiple GSIs', () => {
      const yaml = generate({
        app: 'test',
        tables: {
          users: dynamoTable({
            pk: 'userId',
            gsi: [
              { pk: 'email', name: 'EmailIndex' },
              { pk: 'tenantId', sk: 'createdAt', name: 'TenantIndex' },
            ],
          }),
        },
      });
      const parsed = parse(yaml);
      const gsis = parsed.resources.Resources.UsersTable.Properties.GlobalSecondaryIndexes;
      
      expect(gsis).toHaveLength(2);
      expect(gsis.map((g: { IndexName: string }) => g.IndexName)).toContain('EmailIndex');
      expect(gsis.map((g: { IndexName: string }) => g.IndexName)).toContain('TenantIndex');
    });

    it('handles GSI with same key as table pk', () => {
      const yaml = generate({
        app: 'test',
        tables: {
          users: dynamoTable({
            pk: 'userId',
            sk: 'createdAt',
            gsi: [{ pk: 'createdAt', name: 'DateIndex' }],
          }),
        },
      });
      const parsed = parse(yaml);
      const attrs = parsed.resources.Resources.UsersTable.Properties.AttributeDefinitions;
      
      // createdAt should only appear once
      const createdAtAttrs = attrs.filter((a: { AttributeName: string }) => a.AttributeName === 'createdAt');
      expect(createdAtAttrs).toHaveLength(1);
    });
  });

  describe('multiple sites', () => {
    it('generates unique resources for each site', () => {
      const yaml = generate({
        app: 'test',
        sites: {
          web: staticSite({ path: 'apps/web', buildOutput: 'dist' }),
          admin: staticSite({ path: 'apps/admin', buildOutput: 'dist' }),
          docs: staticSite({ path: 'apps/docs', buildOutput: 'build' }),
        },
      });
      const parsed = parse(yaml);
      
      expect(parsed.resources.Resources.WebBucket).toBeDefined();
      expect(parsed.resources.Resources.AdminBucket).toBeDefined();
      expect(parsed.resources.Resources.DocsBucket).toBeDefined();
      
      expect(parsed.resources.Resources.WebDistribution).toBeDefined();
      expect(parsed.resources.Resources.AdminDistribution).toBeDefined();
      expect(parsed.resources.Resources.DocsDistribution).toBeDefined();
    });

    it('aggregates s3Sync configs for all sites', () => {
      const yaml = generate({
        app: 'test',
        sites: {
          web: staticSite({ path: 'apps/web', buildOutput: 'dist' }),
          admin: staticSite({ path: 'apps/admin', buildOutput: 'dist' }),
        },
      });
      const parsed = parse(yaml);
      
      expect(parsed.custom.s3Sync).toHaveLength(2);
    });
  });

  describe('multiple tables', () => {
    it('generates IAM for all tables', () => {
      const yaml = generate({
        app: 'test',
        tables: {
          users: dynamoTable({ pk: 'userId' }),
          posts: dynamoTable({ pk: 'postId' }),
          comments: dynamoTable({ pk: 'commentId' }),
        },
      });
      const parsed = parse(yaml);
      
      // Should have one statement with resources for all tables
      expect(parsed.provider.iam.role.statements).toHaveLength(1);
      // 3 tables * 2 resources each (table + indexes)
      expect(parsed.provider.iam.role.statements[0].Resource).toHaveLength(6);
    });

    it('generates env vars for all tables', () => {
      const yaml = generate({
        app: 'test',
        tables: {
          users: dynamoTable({ pk: 'userId' }),
          posts: dynamoTable({ pk: 'postId' }),
        },
      });
      const parsed = parse(yaml);
      
      expect(parsed.provider.environment.USERS_TABLE).toBeDefined();
      expect(parsed.provider.environment.POSTS_TABLE).toBeDefined();
    });
  });

  describe('password policy defaults', () => {
    it('uses sensible defaults when no policy provided', () => {
      const yaml = generate({
        app: 'test',
        auth: cognitoAuth({ emailLogin: true }),
      });
      const parsed = parse(yaml);
      const policy = parsed.resources.Resources.UserPool.Properties.Policies.PasswordPolicy;
      
      expect(policy.MinimumLength).toBe(8);
      expect(policy.RequireNumbers).toBe(true);
      expect(policy.RequireUppercase).toBe(true);
      expect(policy.RequireLowercase).toBe(true);
      expect(policy.RequireSymbols).toBe(false);
    });

    it('allows overriding individual policy settings', () => {
      const yaml = generate({
        app: 'test',
        auth: cognitoAuth({
          emailLogin: true,
          passwordPolicy: { minLength: 16 },
        }),
      });
      const parsed = parse(yaml);
      const policy = parsed.resources.Resources.UserPool.Properties.Policies.PasswordPolicy;
      
      expect(policy.MinimumLength).toBe(16);
      // Other defaults should still apply
      expect(policy.RequireNumbers).toBe(true);
    });
  });

  describe('domain configurations', () => {
    it('handles site with domain but no Route53', () => {
      const yaml = generate({
        app: 'test',
        sites: {
          web: staticSite({
            path: 'apps/web',
            buildOutput: 'dist',
            domain: {
              domain: 'www.example.com',
              certificateArn: 'arn:aws:acm:us-east-1:123:cert/abc',
            },
          }),
        },
      });
      const parsed = parse(yaml);
      
      expect(parsed.resources.Resources.WebDnsRecord).toBeUndefined();
      expect(parsed.resources.Resources.WebDistribution.Properties.DistributionConfig.Aliases).toContain('www.example.com');
    });

    it('handles API with domain but no Route53', () => {
      const yaml = generate({
        app: 'test',
        api: api({
          routes: { 'GET /': 'handler.handler' },
          domain: {
            domain: 'api.example.com',
            certificateArn: 'arn:aws:acm:us-east-1:123:cert/abc',
          },
        }),
      });
      const parsed = parse(yaml);
      
      expect(parsed.resources.Resources.ApiDnsRecord).toBeUndefined();
      expect(parsed.resources.Resources.ApiDomainName).toBeDefined();
    });
  });

  describe('combined env sources', () => {
    it('merges user env, cognito env, and table env', () => {
      const yaml = generate({
        app: 'test',
        env: { NODE_ENV: 'production' },
        auth: cognitoAuth({ emailLogin: true }),
        tables: { users: dynamoTable({ pk: 'userId' }) },
      });
      const parsed = parse(yaml);
      
      expect(parsed.provider.environment.NODE_ENV).toBe('production');
      expect(parsed.provider.environment.USER_POOL_ID).toBeDefined();
      expect(parsed.provider.environment.USERS_TABLE).toBeDefined();
    });
  });
});

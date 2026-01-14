import { describe, it, expect } from 'vitest';
import {
  dynamoTable,
  generateDynamoTableResources,
  generateDynamoTableIamStatements,
  generateDynamoTableEnv,
  generateDynamoPlugins,
  generateDynamoCustom,
} from '../../src/constructs/dynamoTable.js';

describe('dynamoTable TTL and streams', () => {
  it('generates TTL configuration', () => {
    const resources = generateDynamoTableResources('sessions', { pk: 'sessionId', ttl: 'expiresAt' });
    expect(resources.SessionsTable.Properties.TimeToLiveSpecification).toEqual({
      AttributeName: 'expiresAt',
      Enabled: true,
    });
  });

  it('generates stream configuration', () => {
    const resources = generateDynamoTableResources('events', { pk: 'eventId', stream: 'NEW_AND_OLD_IMAGES' });
    expect(resources.EventsTable.Properties.StreamSpecification).toEqual({
      StreamViewType: 'NEW_AND_OLD_IMAGES',
    });
  });
});

describe('dynamoTable', () => {
  it('creates a dynamo table result', () => {
    const result = dynamoTable({ pk: 'userId' });
    expect(result._type).toBe('dynamoTable');
    expect(result.options.pk).toBe('userId');
  });

  it('includes sort key when provided', () => {
    const result = dynamoTable({ pk: 'userId', sk: 'timestamp' });
    expect(result.options.sk).toBe('timestamp');
  });

  it('includes GSIs when provided', () => {
    const result = dynamoTable({
      pk: 'userId',
      gsi: [{ pk: 'email', name: 'EmailIndex' }],
    });
    expect(result.options.gsi).toHaveLength(1);
    expect(result.options.gsi![0].name).toBe('EmailIndex');
  });

  it('includes localSeed when provided', () => {
    const result = dynamoTable({
      pk: 'userId',
      localSeed: './seed/users.json',
    });
    expect(result.options.localSeed).toBe('./seed/users.json');
  });
});

describe('generateDynamoTableResources', () => {
  it('generates DynamoDB table resource', () => {
    const resources = generateDynamoTableResources('users', { pk: 'userId' });
    expect(resources.UsersTable).toBeDefined();
    expect(resources.UsersTable.Type).toBe('AWS::DynamoDB::Table');
  });

  it('uses PAY_PER_REQUEST billing mode', () => {
    const resources = generateDynamoTableResources('users', { pk: 'userId' });
    expect(resources.UsersTable.Properties.BillingMode).toBe('PAY_PER_REQUEST');
  });

  it('generates partition key schema', () => {
    const resources = generateDynamoTableResources('users', { pk: 'userId' });
    expect(resources.UsersTable.Properties.KeySchema).toContainEqual({
      AttributeName: 'userId',
      KeyType: 'HASH',
    });
  });

  it('generates sort key schema when provided', () => {
    const resources = generateDynamoTableResources('users', { pk: 'userId', sk: 'createdAt' });
    expect(resources.UsersTable.Properties.KeySchema).toContainEqual({
      AttributeName: 'createdAt',
      KeyType: 'RANGE',
    });
  });

  it('generates attribute definitions for keys', () => {
    const resources = generateDynamoTableResources('users', { pk: 'userId', sk: 'createdAt' });
    const attrs = resources.UsersTable.Properties.AttributeDefinitions as Array<{ AttributeName: string }>;
    expect(attrs.map(a => a.AttributeName)).toContain('userId');
    expect(attrs.map(a => a.AttributeName)).toContain('createdAt');
  });

  it('generates GSI configuration', () => {
    const resources = generateDynamoTableResources('users', {
      pk: 'userId',
      gsi: [{ pk: 'email', name: 'EmailIndex' }],
    });
    const gsis = resources.UsersTable.Properties.GlobalSecondaryIndexes as Array<{ IndexName: string }>;
    expect(gsis).toHaveLength(1);
    expect(gsis[0].IndexName).toBe('EmailIndex');
  });

  it('adds GSI key attributes to definitions', () => {
    const resources = generateDynamoTableResources('users', {
      pk: 'userId',
      gsi: [{ pk: 'email', name: 'EmailIndex' }],
    });
    const attrs = resources.UsersTable.Properties.AttributeDefinitions as Array<{ AttributeName: string }>;
    expect(attrs.map(a => a.AttributeName)).toContain('email');
  });

  it('handles GSI with sort key', () => {
    const resources = generateDynamoTableResources('users', {
      pk: 'userId',
      gsi: [{ pk: 'tenantId', sk: 'createdAt', name: 'TenantIndex' }],
    });
    const gsis = resources.UsersTable.Properties.GlobalSecondaryIndexes as Array<{ KeySchema: Array<{ AttributeName: string; KeyType: string }> }>;
    expect(gsis[0].KeySchema).toContainEqual({ AttributeName: 'tenantId', KeyType: 'HASH' });
    expect(gsis[0].KeySchema).toContainEqual({ AttributeName: 'createdAt', KeyType: 'RANGE' });
  });

  it('uses PascalCase for resource names', () => {
    const resources = generateDynamoTableResources('userProfiles', { pk: 'userId' });
    expect(resources.UserProfilesTable).toBeDefined();
  });
});

describe('generateDynamoTableIamStatements', () => {
  it('returns empty array when no tables', () => {
    const statements = generateDynamoTableIamStatements({});
    expect(statements).toEqual([]);
  });

  it('generates IAM statement with DynamoDB actions', () => {
    const statements = generateDynamoTableIamStatements({
      users: dynamoTable({ pk: 'userId' }),
    });
    
    expect(statements).toHaveLength(1);
    expect(statements[0].Effect).toBe('Allow');
    expect(statements[0].Action).toContain('dynamodb:GetItem');
    expect(statements[0].Action).toContain('dynamodb:PutItem');
    expect(statements[0].Action).toContain('dynamodb:Query');
  });

  it('includes table ARN and index ARN in resources', () => {
    const statements = generateDynamoTableIamStatements({
      users: dynamoTable({ pk: 'userId' }),
    });
    
    const resources = statements[0].Resource as Array<unknown>;
    expect(resources).toHaveLength(2); // Table ARN + index ARN
  });

  it('handles multiple tables', () => {
    const statements = generateDynamoTableIamStatements({
      users: dynamoTable({ pk: 'userId' }),
      posts: dynamoTable({ pk: 'postId' }),
    });
    
    const resources = statements[0].Resource as Array<unknown>;
    expect(resources).toHaveLength(4); // 2 tables * 2 resources each
  });
});

describe('generateDynamoTableEnv', () => {
  it('generates environment variable for table', () => {
    const env = generateDynamoTableEnv({
      users: dynamoTable({ pk: 'userId' }),
    });
    
    expect(env.USERS_TABLE).toBeDefined();
    expect(env.USERS_TABLE.Ref).toBe('UsersTable');
  });

  it('handles multiple tables', () => {
    const env = generateDynamoTableEnv({
      users: dynamoTable({ pk: 'userId' }),
      posts: dynamoTable({ pk: 'postId' }),
    });
    
    expect(env.USERS_TABLE).toBeDefined();
    expect(env.POSTS_TABLE).toBeDefined();
  });

  it('uses uppercase snake_case for env var names', () => {
    const env = generateDynamoTableEnv({
      userProfiles: dynamoTable({ pk: 'userId' }),
    });
    
    expect(env.USERPROFILES_TABLE).toBeDefined();
  });
});

describe('generateDynamoPlugins', () => {
  it('returns empty array when no tables', () => {
    const plugins = generateDynamoPlugins({});
    expect(plugins).toEqual([]);
  });

  it('returns serverless-dynamodb plugin when tables exist', () => {
    const plugins = generateDynamoPlugins({
      users: dynamoTable({ pk: 'userId' }),
    });
    expect(plugins).toContain('serverless-dynamodb');
  });
});

describe('generateDynamoCustom', () => {
  it('returns empty object when no tables', () => {
    const custom = generateDynamoCustom({}, 'my-app');
    expect(custom).toEqual({});
  });

  it('generates dynamodb configuration when tables exist', () => {
    const custom = generateDynamoCustom({
      users: dynamoTable({ pk: 'userId' }),
    }, 'my-app');
    
    expect(custom.dynamodb).toBeDefined();
    const dynamodb = custom.dynamodb as Record<string, unknown>;
    expect(dynamodb.stages).toContain('local');
    expect(dynamodb.stages).toContain('dev');
  });

  it('configures in-memory database with migration', () => {
    const custom = generateDynamoCustom({
      users: dynamoTable({ pk: 'userId' }),
    }, 'my-app');
    
    const dynamodb = custom.dynamodb as Record<string, { inMemory: boolean; migrate: boolean }>;
    expect(dynamodb.start.inMemory).toBe(true);
    expect(dynamodb.start.migrate).toBe(true);
  });

  it('includes seed configuration when localSeed provided', () => {
    const custom = generateDynamoCustom({
      users: dynamoTable({ pk: 'userId', localSeed: './seed/users.json' }),
    }, 'my-app');
    
    const dynamodb = custom.dynamodb as Record<string, unknown>;
    expect(dynamodb.seed).toBeDefined();
    const seed = dynamodb.seed as Record<string, { sources: Array<{ table: string; sources: string[] }> }>;
    expect(seed.local.sources[0].table).toBe('my-app-local-users');
    expect(seed.local.sources[0].sources).toContain('./seed/users.json');
  });

  it('enables seed in start config when localSeed provided', () => {
    const custom = generateDynamoCustom({
      users: dynamoTable({ pk: 'userId', localSeed: './seed/users.json' }),
    }, 'my-app');
    
    const dynamodb = custom.dynamodb as Record<string, { seed: boolean }>;
    expect(dynamodb.start.seed).toBe(true);
  });

  it('does not enable seed when no localSeed', () => {
    const custom = generateDynamoCustom({
      users: dynamoTable({ pk: 'userId' }),
    }, 'my-app');
    
    const dynamodb = custom.dynamodb as Record<string, { seed?: boolean }>;
    expect(dynamodb.start.seed).toBeUndefined();
  });
});

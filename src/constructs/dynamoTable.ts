import type { DynamoTableOptions, DynamoTableResult, CloudFormationResource, IamStatement } from '../types.js';

export function dynamoTable(options: DynamoTableOptions): DynamoTableResult {
  return { _type: 'dynamoTable', options };
}

export function generateDynamoTableResources(
  name: string,
  options: DynamoTableOptions
): Record<string, CloudFormationResource> {
  const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
  const tableName = `${pascalName}Table`;

  const keySchema: { AttributeName: string; KeyType: string }[] = [
    { AttributeName: options.pk, KeyType: 'HASH' },
  ];

  const attributeDefinitions: { AttributeName: string; AttributeType: string }[] = [
    { AttributeName: options.pk, AttributeType: 'S' },
  ];

  if (options.sk) {
    keySchema.push({ AttributeName: options.sk, KeyType: 'RANGE' });
    attributeDefinitions.push({ AttributeName: options.sk, AttributeType: 'S' });
  }

  const gsis = options.gsi?.map((gsi) => {
    if (!attributeDefinitions.find((a) => a.AttributeName === gsi.pk)) {
      attributeDefinitions.push({ AttributeName: gsi.pk, AttributeType: 'S' });
    }
    if (gsi.sk && !attributeDefinitions.find((a) => a.AttributeName === gsi.sk)) {
      attributeDefinitions.push({ AttributeName: gsi.sk, AttributeType: 'S' });
    }

    const gsiKeySchema = [{ AttributeName: gsi.pk, KeyType: 'HASH' }];
    if (gsi.sk) gsiKeySchema.push({ AttributeName: gsi.sk, KeyType: 'RANGE' });

    return {
      IndexName: gsi.name,
      KeySchema: gsiKeySchema,
      Projection: { ProjectionType: 'ALL' },
    };
  });

  const properties: Record<string, unknown> = {
    TableName: { 'Fn::Sub': `\${AWS::StackName}-${name}` },
    BillingMode: 'PAY_PER_REQUEST',
    KeySchema: keySchema,
    AttributeDefinitions: attributeDefinitions,
  };

  if (gsis?.length) {
    properties.GlobalSecondaryIndexes = gsis;
  }

  if (options.ttl) {
    properties.TimeToLiveSpecification = {
      AttributeName: options.ttl,
      Enabled: true,
    };
  }

  if (options.stream) {
    properties.StreamSpecification = {
      StreamViewType: options.stream,
    };
  }

  return {
    [tableName]: {
      Type: 'AWS::DynamoDB::Table',
      Properties: properties,
    },
  };
}

export function generateDynamoTableIamStatements(
  tables: Record<string, DynamoTableResult>
): IamStatement[] {
  const tableNames = Object.keys(tables);
  if (tableNames.length === 0) return [];

  const resources = tableNames.flatMap((name) => {
    const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
    return [
      { 'Fn::GetAtt': [`${pascalName}Table`, 'Arn'] },
      { 'Fn::Sub': `\${${pascalName}Table.Arn}/index/*` },
    ];
  });

  return [
    {
      Effect: 'Allow',
      Action: [
        'dynamodb:GetItem',
        'dynamodb:PutItem',
        'dynamodb:UpdateItem',
        'dynamodb:DeleteItem',
        'dynamodb:Query',
        'dynamodb:Scan',
        'dynamodb:BatchGetItem',
        'dynamodb:BatchWriteItem',
      ],
      Resource: resources as IamStatement['Resource'],
    },
  ];
}

export function generateDynamoTableEnv(
  tables: Record<string, DynamoTableResult>
): Record<string, { Ref: string }> {
  const env: Record<string, { Ref: string }> = {};
  for (const name of Object.keys(tables)) {
    const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
    const envKey = `${name.toUpperCase()}_TABLE`;
    env[envKey] = { Ref: `${pascalName}Table` };
  }
  return env;
}

export function generateDynamoPlugins(tables: Record<string, DynamoTableResult>): string[] {
  // Always include dynamodb plugin if we have tables (for local dev)
  if (Object.keys(tables).length > 0) {
    return ['serverless-dynamodb'];
  }
  return [];
}

export function generateDynamoCustom(
  tables: Record<string, DynamoTableResult>,
  serviceName: string
): Record<string, unknown> {
  if (Object.keys(tables).length === 0) return {};

  const seedSources = Object.entries(tables)
    .filter(([, t]) => t.options.localSeed)
    .map(([name, t]) => ({
      table: `${serviceName}-local-${name}`,
      sources: [t.options.localSeed],
    }));

  return {
    dynamodb: {
      stages: ['local', 'dev'],
      start: {
        port: 8000,
        inMemory: true,
        migrate: true,
        ...(seedSources.length > 0 ? { seed: true } : {}),
      },
      ...(seedSources.length > 0
        ? { seed: { local: { sources: seedSources } } }
        : {}),
    },
  };
}

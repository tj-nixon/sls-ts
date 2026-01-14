import type { CloudFormationResource, FunctionConfig, IamStatement, LambdaConfig } from '../types.js';

export type S3Handler = string | ({ handler: string } & LambdaConfig);

export interface S3BucketOptions {
  cors?: boolean;
  versioning?: boolean;
  expiration?: number; // Days until objects expire
  handlers?: {
    onCreate?: S3Handler;
    onDelete?: S3Handler;
  };
}

export interface S3BucketResult {
  _type: 's3Bucket';
  options: S3BucketOptions;
}

export function s3Bucket(options: S3BucketOptions = {}): S3BucketResult {
  return { _type: 's3Bucket', options };
}

export function generateS3BucketResources(
  name: string,
  options: S3BucketOptions
): Record<string, CloudFormationResource> {
  const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
  const bucketName = `${pascalName}Bucket`;

  const corsConfig = options.cors
    ? {
        CorsConfiguration: {
          CorsRules: [
            {
              AllowedHeaders: ['*'],
              AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'],
              AllowedOrigins: ['*'],
              MaxAge: 3000,
            },
          ],
        },
      }
    : {};

  const versioningConfig = options.versioning
    ? { VersioningConfiguration: { Status: 'Enabled' } }
    : {};

  const lifecycleConfig = options.expiration
    ? {
        LifecycleConfiguration: {
          Rules: [
            {
              Id: 'ExpireObjects',
              Status: 'Enabled',
              ExpirationInDays: options.expiration,
            },
          ],
        },
      }
    : {};

  return {
    [bucketName]: {
      Type: 'AWS::S3::Bucket',
      Properties: {
        BucketName: { 'Fn::Sub': `\${AWS::StackName}-${name}-\${AWS::AccountId}` },
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
        ...corsConfig,
        ...versioningConfig,
        ...lifecycleConfig,
      },
    },
  };
}

function resolveHandler(config: S3Handler): { handler: string; timeout?: number; memorySize?: number } {
  if (typeof config === 'string') return { handler: config };
  return config;
}

export function generateS3BucketFunctions(
  name: string,
  options: S3BucketOptions
): Record<string, FunctionConfig> {
  if (!options.handlers) return {};

  const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
  const functions: Record<string, FunctionConfig> = {};

  if (options.handlers.onCreate) {
    const { handler, timeout, memorySize } = resolveHandler(options.handlers.onCreate);
    functions[`${name}OnCreate`] = {
      handler,
      events: [
        {
          s3: {
            bucket: { Ref: `${pascalName}Bucket` },
            event: 's3:ObjectCreated:*',
            existing: true,
          },
        } as never,
      ],
      ...(timeout ? { timeout } : {}),
      ...(memorySize ? { memorySize } : {}),
    };
  }

  if (options.handlers.onDelete) {
    const { handler, timeout, memorySize } = resolveHandler(options.handlers.onDelete);
    functions[`${name}OnDelete`] = {
      handler,
      events: [
        {
          s3: {
            bucket: { Ref: `${pascalName}Bucket` },
            event: 's3:ObjectRemoved:*',
            existing: true,
          },
        } as never,
      ],
      ...(timeout ? { timeout } : {}),
      ...(memorySize ? { memorySize } : {}),
    };
  }

  return functions;
}

export function generateS3BucketIamStatements(
  buckets: Record<string, S3BucketResult>
): IamStatement[] {
  const bucketNames = Object.keys(buckets);
  if (bucketNames.length === 0) return [];

  const resources = bucketNames.flatMap((name) => {
    const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
    return [
      { 'Fn::GetAtt': [`${pascalName}Bucket`, 'Arn'] },
      { 'Fn::Sub': `\${${pascalName}Bucket.Arn}/*` },
    ];
  });

  return [
    {
      Effect: 'Allow',
      Action: [
        's3:GetObject',
        's3:PutObject',
        's3:DeleteObject',
        's3:ListBucket',
        's3:GetObjectTagging',
        's3:PutObjectTagging',
      ],
      Resource: resources as IamStatement['Resource'],
    },
  ];
}

export function generateS3BucketEnv(
  buckets: Record<string, S3BucketResult>
): Record<string, { Ref: string }> {
  const env: Record<string, { Ref: string }> = {};
  for (const name of Object.keys(buckets)) {
    const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
    env[`${name.toUpperCase()}_BUCKET`] = { Ref: `${pascalName}Bucket` };
  }
  return env;
}

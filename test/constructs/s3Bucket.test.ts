import { describe, it, expect } from 'vitest';
import { s3Bucket, generateS3BucketResources, generateS3BucketFunctions, generateS3BucketIamStatements, generateS3BucketEnv } from '../../src/constructs/s3Bucket.js';

describe('s3Bucket', () => {
  it('creates an S3 bucket result', () => {
    const result = s3Bucket();
    expect(result._type).toBe('s3Bucket');
  });

  it('includes CORS configuration', () => {
    const result = s3Bucket({ cors: true });
    expect(result.options.cors).toBe(true);
  });

  it('includes versioning', () => {
    const result = s3Bucket({ versioning: true });
    expect(result.options.versioning).toBe(true);
  });

  it('includes expiration', () => {
    const result = s3Bucket({ expiration: 30 });
    expect(result.options.expiration).toBe(30);
  });

  it('includes handlers', () => {
    const result = s3Bucket({ handlers: { onCreate: 'handler.onCreate' } });
    expect(result.options.handlers?.onCreate).toBe('handler.onCreate');
  });
});

describe('generateS3BucketResources', () => {
  it('generates S3 bucket resource', () => {
    const resources = generateS3BucketResources('uploads', {});
    expect(resources.UploadsBucket).toBeDefined();
    expect(resources.UploadsBucket.Type).toBe('AWS::S3::Bucket');
  });

  it('blocks public access by default', () => {
    const resources = generateS3BucketResources('uploads', {});
    expect(resources.UploadsBucket.Properties.PublicAccessBlockConfiguration).toEqual({
      BlockPublicAcls: true,
      BlockPublicPolicy: true,
      IgnorePublicAcls: true,
      RestrictPublicBuckets: true,
    });
  });

  it('includes CORS configuration when enabled', () => {
    const resources = generateS3BucketResources('uploads', { cors: true });
    expect(resources.UploadsBucket.Properties.CorsConfiguration).toBeDefined();
  });

  it('includes versioning when enabled', () => {
    const resources = generateS3BucketResources('uploads', { versioning: true });
    expect(resources.UploadsBucket.Properties.VersioningConfiguration).toEqual({ Status: 'Enabled' });
  });

  it('includes lifecycle rule for expiration', () => {
    const resources = generateS3BucketResources('uploads', { expiration: 30 });
    expect(resources.UploadsBucket.Properties.LifecycleConfiguration).toBeDefined();
  });
});

describe('generateS3BucketFunctions', () => {
  it('returns empty when no handlers', () => {
    const functions = generateS3BucketFunctions('uploads', {});
    expect(Object.keys(functions)).toHaveLength(0);
  });

  it('generates onCreate handler', () => {
    const functions = generateS3BucketFunctions('uploads', { handlers: { onCreate: 'handler.onCreate' } });
    expect(functions.uploadsOnCreate).toBeDefined();
    expect(functions.uploadsOnCreate.handler).toBe('handler.onCreate');
  });

  it('generates onDelete handler', () => {
    const functions = generateS3BucketFunctions('uploads', { handlers: { onDelete: 'handler.onDelete' } });
    expect(functions.uploadsOnDelete).toBeDefined();
    expect(functions.uploadsOnDelete.handler).toBe('handler.onDelete');
  });

  it('generates both handlers', () => {
    const functions = generateS3BucketFunctions('uploads', { 
      handlers: { onCreate: 'handler.onCreate', onDelete: 'handler.onDelete' } 
    });
    expect(functions.uploadsOnCreate).toBeDefined();
    expect(functions.uploadsOnDelete).toBeDefined();
  });
});

describe('generateS3BucketIamStatements', () => {
  it('returns empty array when no buckets', () => {
    const statements = generateS3BucketIamStatements({});
    expect(statements).toEqual([]);
  });

  it('generates IAM statement for S3 actions', () => {
    const statements = generateS3BucketIamStatements({
      uploads: s3Bucket(),
    });
    expect(statements).toHaveLength(1);
    expect(statements[0].Action).toContain('s3:GetObject');
    expect(statements[0].Action).toContain('s3:PutObject');
    expect(statements[0].Action).toContain('s3:DeleteObject');
  });

  it('includes bucket ARN and objects ARN', () => {
    const statements = generateS3BucketIamStatements({
      uploads: s3Bucket(),
    });
    const resources = statements[0].Resource as Array<unknown>;
    expect(resources).toHaveLength(2);
  });
});

describe('generateS3BucketEnv', () => {
  it('generates bucket name environment variable', () => {
    const env = generateS3BucketEnv({
      uploads: s3Bucket(),
    });
    expect(env.UPLOADS_BUCKET).toEqual({ Ref: 'UploadsBucket' });
  });
});

export { defineConfig, generate, resolveConfig } from './generator.js';
export { staticSite } from './constructs/staticSite.js';
export { api } from './constructs/api.js';
export { dynamoTable } from './constructs/dynamoTable.js';
export { cognitoAuth } from './constructs/cognitoAuth.js';
export { sqs } from './constructs/sqs.js';
export { sns } from './constructs/sns.js';
export { schedule } from './constructs/schedule.js';
export { s3Bucket } from './constructs/s3Bucket.js';
export { ses } from './constructs/ses.js';
export { websocket } from './constructs/websocket.js';
export { eventBridge } from './constructs/eventBridge.js';
export { ssm } from './ssm.js';
export { generateEnvFiles, getLocalEnvTemplate } from './env.js';

export type {
  SlsKitConfig,
  StageConfig,
  StaticSiteOptions,
  ApiOptions,
  DynamoTableOptions,
  CognitoAuthOptions,
  GSIDefinition,
  PasswordPolicy,
  CacheBehavior,
  DomainConfig,
  SsmRef,
  EnvValue,
  LambdaConfig,
  SqsQueueResult,
  SnsTopicResult,
  ScheduleResult,
  S3BucketResult,
  SesResult,
  WebSocketResult,
  EventBridgeResult,
} from './types.js';

export type { SqsQueueOptions } from './constructs/sqs.js';
export type { SnsTopicOptions } from './constructs/sns.js';
export type { ScheduleOptions } from './constructs/schedule.js';
export type { S3BucketOptions } from './constructs/s3Bucket.js';
export type { SesOptions } from './constructs/ses.js';
export type { WebSocketOptions } from './constructs/websocket.js';
export type { EventBridgeOptions, EventPattern } from './constructs/eventBridge.js';
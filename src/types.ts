export interface DomainConfig {
  domain: string;
  certificateArn: string;
  hostedZoneId?: string; // If provided, creates Route53 record
}

/** Lambda function configuration options */
export interface LambdaConfig {
  timeout?: number;      // Seconds (default: 6, max: 900)
  memorySize?: number;   // MB (default: 1024, min: 128, max: 10240)
  runtime?: 'nodejs18.x' | 'nodejs20.x' | 'nodejs22.x';
}

export interface StaticSiteOptions {
  path: string;
  buildOutput: string;
  domain?: DomainConfig;
  cacheBehavior?: CacheBehavior;
  /** @deprecated Use domain.domain instead */
  customDomain?: string;
  /** @deprecated Use domain.certificateArn instead */
  certificateArn?: string;
}

export interface CacheBehavior {
  compress?: boolean;
  defaultTTL?: number;
  maxTTL?: number;
  minTTL?: number;
}

export interface ApiOptions {
  routes: Record<string, string | { handler: string } & LambdaConfig>;
  authorizer?: 'cognito' | 'custom';
  cors?: boolean;
  domain?: DomainConfig;
  defaults?: LambdaConfig;
}

export interface GSIDefinition {
  pk: string;
  sk?: string;
  name: string;
}

export interface DynamoTableOptions {
  pk: string;
  sk?: string;
  gsi?: GSIDefinition[];
  ttl?: string;           // Attribute name for TTL (e.g., 'expiresAt')
  stream?: 'NEW_IMAGE' | 'OLD_IMAGE' | 'NEW_AND_OLD_IMAGES' | 'KEYS_ONLY';
  localSeed?: string;
}

export interface PasswordPolicy {
  minLength?: number;
  requireNumbers?: boolean;
  requireSymbols?: boolean;
  requireUppercase?: boolean;
  requireLowercase?: boolean;
}

export interface CognitoAuthOptions {
  emailLogin: boolean;
  selfSignUp?: boolean;                    // Allow users to register themselves (default: true)
  emailVerification?: boolean;             // Require email verification (default: true)
  mfa?: 'OFF' | 'OPTIONAL' | 'ON';        // Multi-factor auth (default: 'OFF')
  passwordPolicy?: PasswordPolicy;
}

export interface SsmRef {
  _type: 'ssm';
  path: string;
  decrypt?: boolean;
}

export type EnvValue = string | SsmRef;

export interface SlsKitConfig {
  app: string;
  env?: Record<string, EnvValue>;
  auth?: CognitoAuthResult;
  tables?: Record<string, DynamoTableResult>;
  api?: ApiResult;
  sites?: Record<string, StaticSiteResult>;
  queues?: Record<string, SqsQueueResult>;
  topics?: Record<string, SnsTopicResult>;
  schedules?: Record<string, ScheduleResult>;
  buckets?: Record<string, S3BucketResult>;
  email?: SesResult;
  websocket?: WebSocketResult;
  events?: Record<string, EventBridgeResult>;
}

// Forward declarations for new constructs
export interface SqsQueueResult {
  _type: 'sqsQueue';
  options: {
    handler: string;
    batchSize?: number;
    maxBatchingWindow?: number;
    visibilityTimeout?: number;
    retentionPeriod?: number;
    dlq?: boolean | { maxReceiveCount: number };
  } & LambdaConfig;
}

export interface SnsTopicResult {
  _type: 'snsTopic';
  options: {
    handler?: string;
    filterPolicy?: Record<string, string[]>;
  } & LambdaConfig;
}

export interface ScheduleResult {
  _type: 'schedule';
  options: {
    handler: string;
    rate?: string;
    cron?: string;
    enabled?: boolean;
    input?: Record<string, unknown>;
  } & LambdaConfig;
}

export interface S3BucketResult {
  _type: 's3Bucket';
  options: {
    cors?: boolean;
    versioning?: boolean;
    expiration?: number;
    handlers?: {
      onCreate?: string | ({ handler: string } & LambdaConfig);
      onDelete?: string | ({ handler: string } & LambdaConfig);
    };
  };
}

export interface SesResult {
  _type: 'ses';
  options: {
    domain: string;
    verifyDomain?: boolean;
    hostedZoneId?: string;
  };
}

export interface WebSocketResult {
  _type: 'websocket';
  options: {
    routes: {
      $connect?: string;
      $disconnect?: string;
      $default?: string;
      [route: string]: string | undefined;
    };
  };
}

export interface EventBridgeResult {
  _type: 'eventBridge';
  options: {
    handler: string;
    pattern: {
      source?: string[];
      'detail-type'?: string[];
      detail?: Record<string, unknown>;
    };
    bus?: string;
    enabled?: boolean;
  } & LambdaConfig;
}

export type StageConfig = SlsKitConfig | ((stage: string) => SlsKitConfig);

export interface StaticSiteResult {
  _type: 'staticSite';
  options: StaticSiteOptions;
}

export interface ApiResult {
  _type: 'api';
  options: ApiOptions;
}

export interface DynamoTableResult {
  _type: 'dynamoTable';
  options: DynamoTableOptions;
}

export interface CognitoAuthResult {
  _type: 'cognitoAuth';
  options: CognitoAuthOptions;
}

export interface ServerlessConfig {
  service: string;
  frameworkVersion: string;
  provider: ProviderConfig;
  plugins?: string[];
  custom?: Record<string, unknown>;
  functions?: Record<string, FunctionConfig>;
  resources?: {
    Resources?: Record<string, CloudFormationResource>;
    Outputs?: Record<string, { Value: unknown }>;
  };
}

export interface ProviderConfig {
  name: string;
  runtime: string;
  stage: string;
  region: string;
  environment?: Record<string, string | { Ref: string } | { 'Fn::GetAtt': string[] }>;
  iam?: { role: { statements: IamStatement[] } };
  httpApi?: {
    cors?: boolean;
    authorizers?: Record<string, HttpApiAuthorizer>;
  };
}

export interface HttpApiAuthorizer {
  type: string;
  identitySource: string;
  issuerUrl: { 'Fn::Sub': string };
  audience: { Ref: string }[];
}

export type IamResource = string | { 'Fn::GetAtt': string[] } | { 'Fn::Sub': string } | { Ref: string };

export interface IamStatement {
  Effect: string;
  Action: string[];
  Resource: IamResource | IamResource[];
}

export interface FunctionConfig {
  handler: string;
  events: FunctionEvent[];
}

export interface FunctionEvent {
  httpApi?: {
    path: string;
    method: string;
    authorizer?: { name: string };
  };
}

export interface CloudFormationResource {
  Type: string;
  Properties: Record<string, unknown>;
  DependsOn?: string | string[];
}

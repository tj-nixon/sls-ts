import { stringify } from 'yaml';
import type { SlsKitConfig, StageConfig, ServerlessConfig, CloudFormationResource, EnvValue } from './types.js';
import { resolveSsmRef } from './ssm.js';
import {
  generateStaticSiteResources,
  generateStaticSitePlugins,
  generateStaticSiteCustom,
  generateStaticSiteOutputs,
} from './constructs/staticSite.js';
import { generateApiFunctions, generateApiPlugins, generateApiCustom, generateApiDomainResources } from './constructs/api.js';
import {
  generateDynamoTableResources,
  generateDynamoTableIamStatements,
  generateDynamoTableEnv,
  generateDynamoPlugins,
  generateDynamoCustom,
} from './constructs/dynamoTable.js';
import {
  generateCognitoResources,
  generateCognitoAuthorizer,
  generateCognitoEnv,
  generateCognitoOutputs,
} from './constructs/cognitoAuth.js';
import {
  generateSqsResources,
  generateSqsFunction,
  generateSqsIamStatements,
  generateSqsEnv,
} from './constructs/sqs.js';
import {
  generateSnsResources,
  generateSnsFunction,
  generateSnsIamStatements,
  generateSnsEnv,
} from './constructs/sns.js';
import { generateScheduleFunction } from './constructs/schedule.js';
import {
  generateS3BucketResources,
  generateS3BucketFunctions,
  generateS3BucketIamStatements,
  generateS3BucketEnv,
} from './constructs/s3Bucket.js';
import {
  generateSesResources,
  generateSesIamStatements,
  generateSesEnv,
} from './constructs/ses.js';
import {
  generateWebSocketFunctions,
  generateWebSocketResources,
  generateWebSocketOutputs,
  generateWebSocketEnv,
  generateWebSocketIamStatements,
} from './constructs/websocket.js';
import {
  generateEventBridgeFunction,
  generateEventBridgeResources,
  generateEventBridgeIamStatements,
} from './constructs/eventBridge.js';

export function defineConfig(config: StageConfig): StageConfig {
  return config;
}

export function resolveConfig(config: StageConfig, stage: string): SlsKitConfig {
  return typeof config === 'function' ? config(stage) : config;
}

export function generate(config: SlsKitConfig): string {
  const serverless: ServerlessConfig = {
    service: config.app,
    frameworkVersion: '3',
    provider: {
      name: 'aws',
      runtime: 'nodejs20.x',
      stage: '${opt:stage, "dev"}',
      region: '${opt:region, "us-east-1"}',
    },
  };

  const plugins: string[] = [];
  const custom: Record<string, unknown> = {};
  const resources: Record<string, CloudFormationResource> = {};
  const outputs: Record<string, { Value: unknown }> = {};
  const iamStatements: ReturnType<typeof generateDynamoTableIamStatements> = [];
  let environment: Record<string, unknown> = {};
  let functions: Record<string, unknown> = {};

  // User-defined environment variables
  if (config.env) {
    for (const [key, value] of Object.entries(config.env)) {
      environment[key] = resolveEnvValue(value);
    }
  }

  // Cognito Auth
  if (config.auth) {
    Object.assign(resources, generateCognitoResources(config.auth.options));
    Object.assign(outputs, generateCognitoOutputs());
    Object.assign(environment, generateCognitoEnv());

    if (config.api?.options.authorizer === 'cognito') {
      serverless.provider.httpApi = {
        cors: config.api.options.cors ?? true,
        authorizers: generateCognitoAuthorizer(),
      };
    }
  }

  // DynamoDB Tables
  if (config.tables) {
    for (const [name, table] of Object.entries(config.tables)) {
      Object.assign(resources, generateDynamoTableResources(name, table.options));
    }
    iamStatements.push(...generateDynamoTableIamStatements(config.tables));
    Object.assign(environment, generateDynamoTableEnv(config.tables));
    plugins.push(...generateDynamoPlugins(config.tables));
    Object.assign(custom, generateDynamoCustom(config.tables, config.app));
  }

  // API
  if (config.api) {
    Object.assign(functions, generateApiFunctions(config.api.options, !!config.auth));
    plugins.push(...generateApiPlugins());
    Object.assign(custom, generateApiCustom());
    Object.assign(resources, generateApiDomainResources(config.api.options));

    if (!serverless.provider.httpApi && config.api.options.cors) {
      serverless.provider.httpApi = { cors: true };
    }
  }

  // SQS Queues
  if (config.queues) {
    for (const [name, queue] of Object.entries(config.queues)) {
      Object.assign(resources, generateSqsResources(name, queue.options));
      Object.assign(functions, generateSqsFunction(name, queue.options));
    }
    iamStatements.push(...generateSqsIamStatements(config.queues));
    Object.assign(environment, generateSqsEnv(config.queues));
  }

  // SNS Topics
  if (config.topics) {
    for (const [name, topic] of Object.entries(config.topics)) {
      Object.assign(resources, generateSnsResources(name, topic.options));
      Object.assign(functions, generateSnsFunction(name, topic.options));
    }
    iamStatements.push(...generateSnsIamStatements(config.topics));
    Object.assign(environment, generateSnsEnv(config.topics));
  }

  // Schedules
  if (config.schedules) {
    for (const [name, sched] of Object.entries(config.schedules)) {
      Object.assign(functions, generateScheduleFunction(name, sched.options));
    }
  }

  // S3 Buckets
  if (config.buckets) {
    for (const [name, bucket] of Object.entries(config.buckets)) {
      Object.assign(resources, generateS3BucketResources(name, bucket.options));
      Object.assign(functions, generateS3BucketFunctions(name, bucket.options));
    }
    iamStatements.push(...generateS3BucketIamStatements(config.buckets));
    Object.assign(environment, generateS3BucketEnv(config.buckets));
  }

  // SES Email
  if (config.email) {
    Object.assign(resources, generateSesResources(config.email.options));
    iamStatements.push(...generateSesIamStatements(config.email));
    Object.assign(environment, generateSesEnv(config.email));
  }

  // WebSocket API
  if (config.websocket) {
    Object.assign(functions, generateWebSocketFunctions(config.websocket.options));
    Object.assign(resources, generateWebSocketResources());
    Object.assign(outputs, generateWebSocketOutputs());
    Object.assign(environment, generateWebSocketEnv());
    iamStatements.push(...(generateWebSocketIamStatements() as unknown as typeof iamStatements));
  }

  // EventBridge Rules
  if (config.events) {
    for (const [name, rule] of Object.entries(config.events)) {
      Object.assign(functions, generateEventBridgeFunction(name, rule.options));
    }
    Object.assign(resources, generateEventBridgeResources(config.events));
    iamStatements.push(...(generateEventBridgeIamStatements(config.events) as unknown as typeof iamStatements));
  }

  // Static Sites
  if (config.sites) {
    const s3SyncConfigs: unknown[] = [];
    const invalidateConfigs: unknown[] = [];

    for (const [name, site] of Object.entries(config.sites)) {
      Object.assign(resources, generateStaticSiteResources(name, site.options));
      Object.assign(outputs, generateStaticSiteOutputs(name));

      const siteCustom = generateStaticSiteCustom(name, site.options);
      s3SyncConfigs.push(...(siteCustom.s3Sync as unknown[]));
      invalidateConfigs.push(...(siteCustom.cloudfrontInvalidate as unknown[]));
    }

    plugins.push(...generateStaticSitePlugins());
    custom.s3Sync = s3SyncConfigs;
    custom.cloudfrontInvalidate = invalidateConfigs;
  }

  // Assemble functions
  if (Object.keys(functions).length > 0) {
    serverless.functions = functions as ServerlessConfig['functions'];
    // Add esbuild for TypeScript/ESM bundling
    plugins.unshift('serverless-esbuild');
    custom.esbuild = {
      bundle: true,
      minify: false,
      sourcemap: true,
      target: 'node20',
      platform: 'node',
      concurrency: 10,
    };
  }

  // Assemble IAM
  if (iamStatements.length > 0) {
    serverless.provider.iam = { role: { statements: iamStatements } };
  }

  // Assemble environment
  if (Object.keys(environment).length > 0) {
    serverless.provider.environment = environment as ServerlessConfig['provider']['environment'];
  }

  // Assemble plugins
  if (plugins.length > 0) {
    serverless.plugins = [...new Set(plugins)];
  }

  // Assemble custom
  if (Object.keys(custom).length > 0) {
    serverless.custom = custom;
  }

  // Assemble resources and outputs
  if (Object.keys(resources).length > 0 || Object.keys(outputs).length > 0) {
    serverless.resources = {};
    if (Object.keys(resources).length > 0) {
      serverless.resources.Resources = resources;
    }
    if (Object.keys(outputs).length > 0) {
      serverless.resources.Outputs = outputs;
    }
  }

  return stringify(serverless, { lineWidth: 0 });
}

function resolveEnvValue(value: EnvValue): string {
  if (typeof value === 'string') return value;
  return resolveSsmRef(value);
}

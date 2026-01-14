import type { CloudFormationResource, FunctionConfig, IamStatement, LambdaConfig } from '../types.js';

export interface SqsQueueOptions extends LambdaConfig {
  handler: string;
  batchSize?: number;
  maxBatchingWindow?: number;
  visibilityTimeout?: number;
  retentionPeriod?: number;
  dlq?: boolean | { maxReceiveCount: number };
}

export interface SqsQueueResult {
  _type: 'sqsQueue';
  options: SqsQueueOptions;
}

export function sqs(options: SqsQueueOptions): SqsQueueResult {
  return { _type: 'sqsQueue', options };
}

export function generateSqsResources(
  name: string,
  options: SqsQueueOptions
): Record<string, CloudFormationResource> {
  const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
  const queueName = `${pascalName}Queue`;
  const dlqName = `${pascalName}Dlq`;

  const resources: Record<string, CloudFormationResource> = {};

  // Dead letter queue if enabled
  if (options.dlq) {
    resources[dlqName] = {
      Type: 'AWS::SQS::Queue',
      Properties: {
        QueueName: { 'Fn::Sub': `\${AWS::StackName}-${name}-dlq` },
        MessageRetentionPeriod: 1209600, // 14 days
      },
    };
  }

  // Main queue
  resources[queueName] = {
    Type: 'AWS::SQS::Queue',
    Properties: {
      QueueName: { 'Fn::Sub': `\${AWS::StackName}-${name}` },
      VisibilityTimeout: options.visibilityTimeout ?? 30,
      MessageRetentionPeriod: options.retentionPeriod ?? 345600, // 4 days
      ...(options.dlq
        ? {
            RedrivePolicy: {
              deadLetterTargetArn: { 'Fn::GetAtt': [dlqName, 'Arn'] },
              maxReceiveCount: typeof options.dlq === 'object' ? options.dlq.maxReceiveCount : 3,
            },
          }
        : {}),
    },
  };

  return resources;
}

export function generateSqsFunction(
  name: string,
  options: SqsQueueOptions
): Record<string, FunctionConfig> {
  const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
  const fnName = `${name}Consumer`;

  return {
    [fnName]: {
      handler: options.handler,
      events: [
        {
          sqs: {
            arn: { 'Fn::GetAtt': [`${pascalName}Queue`, 'Arn'] },
            batchSize: options.batchSize ?? 10,
            ...(options.maxBatchingWindow ? { maximumBatchingWindow: options.maxBatchingWindow } : {}),
          },
        } as never,
      ],
      ...(options.timeout ? { timeout: options.timeout } : {}),
      ...(options.memorySize ? { memorySize: options.memorySize } : {}),
    },
  };
}

export function generateSqsIamStatements(
  queues: Record<string, SqsQueueResult>
): IamStatement[] {
  const queueNames = Object.keys(queues);
  if (queueNames.length === 0) return [];

  const resources = queueNames.flatMap((name) => {
    const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
    const arns: Array<{ 'Fn::GetAtt': string[] }> = [{ 'Fn::GetAtt': [`${pascalName}Queue`, 'Arn'] }];
    if (queues[name].options.dlq) {
      arns.push({ 'Fn::GetAtt': [`${pascalName}Dlq`, 'Arn'] });
    }
    return arns;
  });

  return [
    {
      Effect: 'Allow',
      Action: ['sqs:SendMessage', 'sqs:ReceiveMessage', 'sqs:DeleteMessage', 'sqs:GetQueueAttributes'],
      Resource: resources as IamStatement['Resource'],
    },
  ];
}

export function generateSqsEnv(
  queues: Record<string, SqsQueueResult>
): Record<string, { Ref: string }> {
  const env: Record<string, { Ref: string }> = {};
  for (const name of Object.keys(queues)) {
    const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
    env[`${name.toUpperCase()}_QUEUE_URL`] = { Ref: `${pascalName}Queue` };
  }
  return env;
}

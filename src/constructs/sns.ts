import type { CloudFormationResource, FunctionConfig, IamStatement, LambdaConfig } from '../types.js';

export interface SnsTopicOptions extends LambdaConfig {
  handler?: string; // Lambda subscriber
  filterPolicy?: Record<string, string[]>;
}

export interface SnsTopicResult {
  _type: 'snsTopic';
  options: SnsTopicOptions;
}

export function sns(options: SnsTopicOptions = {}): SnsTopicResult {
  return { _type: 'snsTopic', options };
}

export function generateSnsResources(
  name: string,
  _options: SnsTopicOptions
): Record<string, CloudFormationResource> {
  const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
  const topicName = `${pascalName}Topic`;

  return {
    [topicName]: {
      Type: 'AWS::SNS::Topic',
      Properties: {
        TopicName: { 'Fn::Sub': `\${AWS::StackName}-${name}` },
      },
    },
  };
}

export function generateSnsFunction(
  name: string,
  options: SnsTopicOptions
): Record<string, FunctionConfig> {
  if (!options.handler) return {};

  const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
  const fnName = `${name}Subscriber`;

  return {
    [fnName]: {
      handler: options.handler,
      events: [
        {
          sns: {
            arn: { Ref: `${pascalName}Topic` },
            ...(options.filterPolicy ? { filterPolicy: options.filterPolicy } : {}),
          },
        } as never,
      ],
      ...(options.timeout ? { timeout: options.timeout } : {}),
      ...(options.memorySize ? { memorySize: options.memorySize } : {}),
    },
  };
}

export function generateSnsIamStatements(
  topics: Record<string, SnsTopicResult>
): IamStatement[] {
  const topicNames = Object.keys(topics);
  if (topicNames.length === 0) return [];

  const resources = topicNames.map((name) => {
    const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
    return { Ref: `${pascalName}Topic` };
  });

  return [
    {
      Effect: 'Allow',
      Action: ['sns:Publish'],
      Resource: resources as unknown as IamStatement['Resource'],
    },
  ];
}

export function generateSnsEnv(
  topics: Record<string, SnsTopicResult>
): Record<string, { Ref: string }> {
  const env: Record<string, { Ref: string }> = {};
  for (const name of Object.keys(topics)) {
    const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
    env[`${name.toUpperCase()}_TOPIC_ARN`] = { Ref: `${pascalName}Topic` };
  }
  return env;
}

import { describe, it, expect } from 'vitest';
import { sqs, generateSqsResources, generateSqsFunction, generateSqsIamStatements, generateSqsEnv } from '../../src/constructs/sqs.js';

describe('sqs', () => {
  it('creates an SQS queue result', () => {
    const result = sqs({ handler: 'src/handlers/process.handler' });
    expect(result._type).toBe('sqsQueue');
    expect(result.options.handler).toBe('src/handlers/process.handler');
  });

  it('includes batch configuration', () => {
    const result = sqs({ handler: 'handler.handler', batchSize: 5, maxBatchingWindow: 10 });
    expect(result.options.batchSize).toBe(5);
    expect(result.options.maxBatchingWindow).toBe(10);
  });

  it('includes DLQ configuration', () => {
    const result = sqs({ handler: 'handler.handler', dlq: { maxReceiveCount: 5 } });
    expect(result.options.dlq).toEqual({ maxReceiveCount: 5 });
  });
});

describe('generateSqsResources', () => {
  it('generates SQS queue resource', () => {
    const resources = generateSqsResources('jobs', { handler: 'handler.handler' });
    expect(resources.JobsQueue).toBeDefined();
    expect(resources.JobsQueue.Type).toBe('AWS::SQS::Queue');
  });

  it('sets default visibility timeout', () => {
    const resources = generateSqsResources('jobs', { handler: 'handler.handler' });
    expect(resources.JobsQueue.Properties.VisibilityTimeout).toBe(30);
  });

  it('uses custom visibility timeout', () => {
    const resources = generateSqsResources('jobs', { handler: 'handler.handler', visibilityTimeout: 60 });
    expect(resources.JobsQueue.Properties.VisibilityTimeout).toBe(60);
  });

  it('generates DLQ when enabled', () => {
    const resources = generateSqsResources('jobs', { handler: 'handler.handler', dlq: true });
    expect(resources.JobsDlq).toBeDefined();
    expect(resources.JobsDlq.Type).toBe('AWS::SQS::Queue');
    expect(resources.JobsQueue.Properties.RedrivePolicy).toBeDefined();
  });

  it('uses custom maxReceiveCount for DLQ', () => {
    const resources = generateSqsResources('jobs', { handler: 'handler.handler', dlq: { maxReceiveCount: 10 } });
    expect((resources.JobsQueue.Properties.RedrivePolicy as Record<string, number>).maxReceiveCount).toBe(10);
  });
});

describe('generateSqsFunction', () => {
  it('generates consumer function', () => {
    const functions = generateSqsFunction('jobs', { handler: 'src/handlers/process.handler' });
    expect(functions.jobsConsumer).toBeDefined();
    expect(functions.jobsConsumer.handler).toBe('src/handlers/process.handler');
  });

  it('configures SQS event trigger', () => {
    const functions = generateSqsFunction('jobs', { handler: 'handler.handler' });
    const event = functions.jobsConsumer.events[0] as { sqs: { batchSize: number } };
    expect(event.sqs).toBeDefined();
    expect(event.sqs.batchSize).toBe(10);
  });

  it('uses custom batch size', () => {
    const functions = generateSqsFunction('jobs', { handler: 'handler.handler', batchSize: 5 });
    const event = functions.jobsConsumer.events[0] as { sqs: { batchSize: number } };
    expect(event.sqs.batchSize).toBe(5);
  });
});

describe('generateSqsIamStatements', () => {
  it('returns empty array when no queues', () => {
    const statements = generateSqsIamStatements({});
    expect(statements).toEqual([]);
  });

  it('generates IAM statement for SQS actions', () => {
    const statements = generateSqsIamStatements({
      jobs: sqs({ handler: 'handler.handler' }),
    });
    expect(statements).toHaveLength(1);
    expect(statements[0].Action).toContain('sqs:SendMessage');
    expect(statements[0].Action).toContain('sqs:ReceiveMessage');
  });

  it('includes DLQ ARN when DLQ enabled', () => {
    const statements = generateSqsIamStatements({
      jobs: sqs({ handler: 'handler.handler', dlq: true }),
    });
    const resources = statements[0].Resource as Array<unknown>;
    expect(resources).toHaveLength(2);
  });
});

describe('generateSqsEnv', () => {
  it('generates queue URL environment variable', () => {
    const env = generateSqsEnv({
      jobs: sqs({ handler: 'handler.handler' }),
    });
    expect(env.JOBS_QUEUE_URL).toEqual({ Ref: 'JobsQueue' });
  });
});

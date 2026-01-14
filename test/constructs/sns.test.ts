import { describe, it, expect } from 'vitest';
import { sns, generateSnsResources, generateSnsFunction, generateSnsIamStatements, generateSnsEnv } from '../../src/constructs/sns.js';

describe('sns', () => {
  it('creates an SNS topic result', () => {
    const result = sns();
    expect(result._type).toBe('snsTopic');
  });

  it('includes handler when provided', () => {
    const result = sns({ handler: 'src/handlers/notify.handler' });
    expect(result.options.handler).toBe('src/handlers/notify.handler');
  });

  it('includes filter policy', () => {
    const result = sns({ handler: 'handler.handler', filterPolicy: { type: ['order'] } });
    expect(result.options.filterPolicy).toEqual({ type: ['order'] });
  });
});

describe('generateSnsResources', () => {
  it('generates SNS topic resource', () => {
    const resources = generateSnsResources('notifications', {});
    expect(resources.NotificationsTopic).toBeDefined();
    expect(resources.NotificationsTopic.Type).toBe('AWS::SNS::Topic');
  });
});

describe('generateSnsFunction', () => {
  it('returns empty when no handler', () => {
    const functions = generateSnsFunction('notifications', {});
    expect(Object.keys(functions)).toHaveLength(0);
  });

  it('generates subscriber function when handler provided', () => {
    const functions = generateSnsFunction('notifications', { handler: 'src/handlers/notify.handler' });
    expect(functions.notificationsSubscriber).toBeDefined();
    expect(functions.notificationsSubscriber.handler).toBe('src/handlers/notify.handler');
  });

  it('configures SNS event trigger', () => {
    const functions = generateSnsFunction('notifications', { handler: 'handler.handler' });
    const event = functions.notificationsSubscriber.events[0] as { sns: unknown };
    expect(event.sns).toBeDefined();
  });
});

describe('generateSnsIamStatements', () => {
  it('returns empty array when no topics', () => {
    const statements = generateSnsIamStatements({});
    expect(statements).toEqual([]);
  });

  it('generates IAM statement for SNS publish', () => {
    const statements = generateSnsIamStatements({
      notifications: sns(),
    });
    expect(statements).toHaveLength(1);
    expect(statements[0].Action).toContain('sns:Publish');
  });
});

describe('generateSnsEnv', () => {
  it('generates topic ARN environment variable', () => {
    const env = generateSnsEnv({
      notifications: sns(),
    });
    expect(env.NOTIFICATIONS_TOPIC_ARN).toEqual({ Ref: 'NotificationsTopic' });
  });
});

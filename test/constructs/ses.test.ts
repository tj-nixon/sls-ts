import { describe, it, expect } from 'vitest';
import { ses, generateSesResources, generateSesIamStatements, generateSesEnv } from '../../src/constructs/ses.js';

describe('ses', () => {
  it('creates an SES result', () => {
    const result = ses({ domain: 'example.com' });
    expect(result._type).toBe('ses');
    expect(result.options.domain).toBe('example.com');
  });

  it('includes verification config', () => {
    const result = ses({ domain: 'example.com', verifyDomain: true, hostedZoneId: 'Z123' });
    expect(result.options.verifyDomain).toBe(true);
    expect(result.options.hostedZoneId).toBe('Z123');
  });
});

describe('generateSesResources', () => {
  it('generates SES email identity resource', () => {
    const resources = generateSesResources({ domain: 'example.com' });
    expect(resources.SesEmailIdentity).toBeDefined();
    expect(resources.SesEmailIdentity.Type).toBe('AWS::SES::EmailIdentity');
    expect(resources.SesEmailIdentity.Properties.EmailIdentity).toBe('example.com');
  });

  it('generates DKIM records when verification enabled', () => {
    const resources = generateSesResources({ domain: 'example.com', verifyDomain: true, hostedZoneId: 'Z123' });
    expect(resources.SesDkimRecord1).toBeDefined();
    expect(resources.SesDkimRecord2).toBeDefined();
    expect(resources.SesDkimRecord3).toBeDefined();
    expect(resources.SesDkimRecord1.Type).toBe('AWS::Route53::RecordSet');
  });

  it('does not generate DKIM records without hostedZoneId', () => {
    const resources = generateSesResources({ domain: 'example.com', verifyDomain: true });
    expect(resources.SesDkimRecord1).toBeUndefined();
  });
});

describe('generateSesIamStatements', () => {
  it('returns empty array when no email config', () => {
    const statements = generateSesIamStatements(undefined);
    expect(statements).toEqual([]);
  });

  it('generates IAM statement for SES actions', () => {
    const statements = generateSesIamStatements(ses({ domain: 'example.com' }));
    expect(statements).toHaveLength(1);
    expect(statements[0].Action).toContain('ses:SendEmail');
    expect(statements[0].Action).toContain('ses:SendRawEmail');
    expect(statements[0].Action).toContain('ses:SendTemplatedEmail');
  });

  it('scopes permissions to specific domain identity', () => {
    const statements = generateSesIamStatements(ses({ domain: 'example.com' }));
    const resource = statements[0].Resource as { 'Fn::Sub': string };
    expect(resource['Fn::Sub']).toContain('identity/example.com');
    expect(resource['Fn::Sub']).not.toBe('*');
  });
});

describe('generateSesEnv', () => {
  it('returns empty when no email config', () => {
    const env = generateSesEnv(undefined);
    expect(env).toEqual({});
  });

  it('generates SES domain environment variable', () => {
    const env = generateSesEnv(ses({ domain: 'example.com' }));
    expect(env.SES_FROM_DOMAIN).toBe('example.com');
  });
});

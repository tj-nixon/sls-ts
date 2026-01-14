import { describe, it, expect } from 'vitest';
import {
  cognitoAuth,
  generateCognitoResources,
  generateCognitoAuthorizer,
  generateCognitoEnv,
  generateCognitoOutputs,
} from '../../src/constructs/cognitoAuth.js';

describe('cognitoAuth selfSignUp and MFA', () => {
  it('allows self sign-up by default', () => {
    const resources = generateCognitoResources({ emailLogin: true });
    expect(resources.UserPool.Properties.AdminCreateUserConfig).toBeUndefined();
  });

  it('disables self sign-up when selfSignUp is false', () => {
    const resources = generateCognitoResources({ emailLogin: true, selfSignUp: false });
    expect(resources.UserPool.Properties.AdminCreateUserConfig).toEqual({
      AllowAdminCreateUserOnly: true,
    });
  });

  it('configures MFA when enabled', () => {
    const resources = generateCognitoResources({ emailLogin: true, mfa: 'OPTIONAL' });
    expect(resources.UserPool.Properties.MfaConfiguration).toBe('OPTIONAL');
    expect(resources.UserPool.Properties.EnabledMfas).toContain('SOFTWARE_TOKEN_MFA');
  });

  it('skips MFA config when OFF', () => {
    const resources = generateCognitoResources({ emailLogin: true, mfa: 'OFF' });
    expect(resources.UserPool.Properties.MfaConfiguration).toBeUndefined();
  });
});

describe('cognitoAuth', () => {
  it('creates a cognito auth result', () => {
    const result = cognitoAuth({ emailLogin: true });
    expect(result._type).toBe('cognitoAuth');
    expect(result.options.emailLogin).toBe(true);
  });

  it('includes password policy when provided', () => {
    const result = cognitoAuth({
      emailLogin: true,
      passwordPolicy: { minLength: 12, requireSymbols: true },
    });
    expect(result.options.passwordPolicy?.minLength).toBe(12);
    expect(result.options.passwordPolicy?.requireSymbols).toBe(true);
  });
});

describe('generateCognitoResources', () => {
  it('generates UserPool resource', () => {
    const resources = generateCognitoResources({ emailLogin: true });
    expect(resources.UserPool).toBeDefined();
    expect(resources.UserPool.Type).toBe('AWS::Cognito::UserPool');
  });

  it('generates UserPoolClient resource', () => {
    const resources = generateCognitoResources({ emailLogin: true });
    expect(resources.UserPoolClient).toBeDefined();
    expect(resources.UserPoolClient.Type).toBe('AWS::Cognito::UserPoolClient');
  });

  it('configures email as username when emailLogin is true', () => {
    const resources = generateCognitoResources({ emailLogin: true });
    expect(resources.UserPool.Properties.UsernameAttributes).toContain('email');
    expect(resources.UserPool.Properties.AutoVerifiedAttributes).toContain('email');
  });

  it('includes email schema when emailLogin is true', () => {
    const resources = generateCognitoResources({ emailLogin: true });
    const schema = resources.UserPool.Properties.Schema as Array<{ Name: string }>;
    expect(schema.some(s => s.Name === 'email')).toBe(true);
  });

  it('uses default password policy', () => {
    const resources = generateCognitoResources({ emailLogin: true });
    const policy = (resources.UserPool.Properties.Policies as { PasswordPolicy: Record<string, unknown> }).PasswordPolicy;
    expect(policy.MinimumLength).toBe(8);
    expect(policy.RequireNumbers).toBe(true);
    expect(policy.RequireUppercase).toBe(true);
    expect(policy.RequireLowercase).toBe(true);
  });

  it('uses custom password policy when provided', () => {
    const resources = generateCognitoResources({
      emailLogin: true,
      passwordPolicy: { minLength: 16, requireSymbols: true },
    });
    const policy = (resources.UserPool.Properties.Policies as { PasswordPolicy: Record<string, unknown> }).PasswordPolicy;
    expect(policy.MinimumLength).toBe(16);
    expect(policy.RequireSymbols).toBe(true);
  });

  it('configures UserPoolClient without secret', () => {
    const resources = generateCognitoResources({ emailLogin: true });
    expect(resources.UserPoolClient.Properties.GenerateSecret).toBe(false);
  });

  it('enables required auth flows', () => {
    const resources = generateCognitoResources({ emailLogin: true });
    const flows = resources.UserPoolClient.Properties.ExplicitAuthFlows as string[];
    expect(flows).toContain('ALLOW_USER_PASSWORD_AUTH');
    expect(flows).toContain('ALLOW_USER_SRP_AUTH');
    expect(flows).toContain('ALLOW_REFRESH_TOKEN_AUTH');
  });
});

describe('generateCognitoAuthorizer', () => {
  it('generates JWT authorizer configuration', () => {
    const authorizers = generateCognitoAuthorizer();
    expect(authorizers.cognito).toBeDefined();
    expect(authorizers.cognito.type).toBe('jwt');
  });

  it('uses Authorization header as identity source', () => {
    const authorizers = generateCognitoAuthorizer();
    expect(authorizers.cognito.identitySource).toBe('$request.header.Authorization');
  });

  it('references UserPool for issuer URL', () => {
    const authorizers = generateCognitoAuthorizer();
    expect(authorizers.cognito.issuerUrl['Fn::Sub']).toContain('${UserPool}');
  });

  it('references UserPoolClient for audience', () => {
    const authorizers = generateCognitoAuthorizer();
    expect(authorizers.cognito.audience).toContainEqual({ Ref: 'UserPoolClient' });
  });
});

describe('generateCognitoEnv', () => {
  it('generates USER_POOL_ID environment variable', () => {
    const env = generateCognitoEnv();
    expect(env.USER_POOL_ID).toEqual({ Ref: 'UserPool' });
  });

  it('generates USER_POOL_CLIENT_ID environment variable', () => {
    const env = generateCognitoEnv();
    expect(env.USER_POOL_CLIENT_ID).toEqual({ Ref: 'UserPoolClient' });
  });
});

describe('generateCognitoOutputs', () => {
  it('generates UserPoolId output with correct format', () => {
    const outputs = generateCognitoOutputs();
    expect(outputs.UserPoolId).toEqual({ Value: { Ref: 'UserPool' } });
  });

  it('generates UserPoolClientId output with correct format', () => {
    const outputs = generateCognitoOutputs();
    expect(outputs.UserPoolClientId).toEqual({ Value: { Ref: 'UserPoolClient' } });
  });

  it('does not include Type property (outputs are not resources)', () => {
    const outputs = generateCognitoOutputs();
    expect((outputs.UserPoolId as any).Type).toBeUndefined();
    expect((outputs.UserPoolClientId as any).Type).toBeUndefined();
  });
});

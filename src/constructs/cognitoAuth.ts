import type { CognitoAuthOptions, CognitoAuthResult, CloudFormationResource, HttpApiAuthorizer } from '../types.js';

export function cognitoAuth(options: CognitoAuthOptions): CognitoAuthResult {
  return { _type: 'cognitoAuth', options };
}

export function generateCognitoResources(
  options: CognitoAuthOptions
): Record<string, CloudFormationResource> {
  const passwordPolicy = {
    MinimumLength: options.passwordPolicy?.minLength ?? 8,
    RequireNumbers: options.passwordPolicy?.requireNumbers ?? true,
    RequireSymbols: options.passwordPolicy?.requireSymbols ?? false,
    RequireUppercase: options.passwordPolicy?.requireUppercase ?? true,
    RequireLowercase: options.passwordPolicy?.requireLowercase ?? true,
  };

  // Self sign-up defaults to true (standard SaaS behavior)
  const allowSelfSignUp = options.selfSignUp !== false;

  // Email verification defaults to true when using email login
  const requireEmailVerification = options.emailVerification !== false && options.emailLogin;

  const userPoolProperties: Record<string, unknown> = {
    UserPoolName: { 'Fn::Sub': '${AWS::StackName}-users' },
    AutoVerifiedAttributes: requireEmailVerification ? ['email'] : [],
    UsernameAttributes: options.emailLogin ? ['email'] : [],
    Policies: { PasswordPolicy: passwordPolicy },
    Schema: options.emailLogin
      ? [
          {
            Name: 'email',
            Required: true,
            Mutable: true,
            AttributeDataType: 'String',
          },
        ]
      : [],
  };

  // Admin-only sign up (no self-registration)
  if (!allowSelfSignUp) {
    userPoolProperties.AdminCreateUserConfig = {
      AllowAdminCreateUserOnly: true,
    };
  }

  // MFA configuration
  if (options.mfa && options.mfa !== 'OFF') {
    userPoolProperties.MfaConfiguration = options.mfa;
    userPoolProperties.EnabledMfas = ['SOFTWARE_TOKEN_MFA'];
  }

  return {
    UserPool: {
      Type: 'AWS::Cognito::UserPool',
      Properties: userPoolProperties,
    },
    UserPoolClient: {
      Type: 'AWS::Cognito::UserPoolClient',
      Properties: {
        ClientName: { 'Fn::Sub': '${AWS::StackName}-client' },
        UserPoolId: { Ref: 'UserPool' },
        GenerateSecret: false,
        ExplicitAuthFlows: [
          'ALLOW_USER_PASSWORD_AUTH',
          'ALLOW_USER_SRP_AUTH',
          'ALLOW_REFRESH_TOKEN_AUTH',
        ],
      },
    },
  };
}

export function generateCognitoAuthorizer(): Record<string, HttpApiAuthorizer> {
  return {
    cognito: {
      type: 'jwt',
      identitySource: '$request.header.Authorization',
      issuerUrl: { 'Fn::Sub': 'https://cognito-idp.${AWS::Region}.amazonaws.com/${UserPool}' },
      audience: [{ Ref: 'UserPoolClient' }],
    },
  };
}

export function generateCognitoEnv(): Record<string, { Ref: string }> {
  return {
    USER_POOL_ID: { Ref: 'UserPool' },
    USER_POOL_CLIENT_ID: { Ref: 'UserPoolClient' },
  };
}

export function generateCognitoOutputs(): Record<string, { Value: unknown }> {
  return {
    UserPoolId: { Value: { Ref: 'UserPool' } },
    UserPoolClientId: { Value: { Ref: 'UserPoolClient' } },
  };
}

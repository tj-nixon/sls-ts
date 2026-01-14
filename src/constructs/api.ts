import type { ApiOptions, ApiResult, FunctionConfig, CloudFormationResource, LambdaConfig } from '../types.js';

export function api(options: ApiOptions): ApiResult {
  return { _type: 'api', options };
}

export function generateApiDomainResources(
  options: ApiOptions
): Record<string, CloudFormationResource> {
  if (!options.domain) return {};

  const resources: Record<string, CloudFormationResource> = {
    ApiDomainName: {
      Type: 'AWS::ApiGatewayV2::DomainName',
      Properties: {
        DomainName: options.domain.domain,
        DomainNameConfigurations: [
          {
            CertificateArn: options.domain.certificateArn,
            EndpointType: 'REGIONAL',
          },
        ],
      },
    },
    ApiMapping: {
      Type: 'AWS::ApiGatewayV2::ApiMapping',
      Properties: {
        ApiId: { Ref: 'HttpApi' },
        DomainName: options.domain.domain,
        Stage: '$default',
      },
      DependsOn: ['ApiDomainName', 'HttpApiStage'],
    },
  };

  if (options.domain.hostedZoneId) {
    resources.ApiDnsRecord = {
      Type: 'AWS::Route53::RecordSet',
      Properties: {
        HostedZoneId: options.domain.hostedZoneId,
        Name: options.domain.domain,
        Type: 'A',
        AliasTarget: {
          DNSName: { 'Fn::GetAtt': ['ApiDomainName', 'RegionalDomainName'] },
          HostedZoneId: { 'Fn::GetAtt': ['ApiDomainName', 'RegionalHostedZoneId'] },
          EvaluateTargetHealth: false,
        },
      },
    };
  }

  return resources;
}

export function generateApiFunctions(
  options: ApiOptions,
  hasAuth: boolean
): Record<string, FunctionConfig> {
  const functions: Record<string, FunctionConfig> = {};

  for (const [route, routeConfig] of Object.entries(options.routes)) {
    const [method, path] = route.split(' ');
    const fnName = generateFunctionName(method, path);

    // Support both string handler and object config
    const isString = typeof routeConfig === 'string';
    const handler = isString ? routeConfig : routeConfig.handler;
    const lambdaConfig: LambdaConfig = isString ? {} : routeConfig;

    const event: FunctionConfig['events'][0] = {
      httpApi: {
        path,
        method: method.toLowerCase(),
        ...(options.authorizer === 'cognito' && hasAuth ? { authorizer: { name: 'cognito' } } : {}),
      },
    };

    functions[fnName] = {
      handler,
      events: [event],
      // Apply defaults first, then route-specific overrides
      ...(options.defaults?.timeout || lambdaConfig.timeout
        ? { timeout: lambdaConfig.timeout ?? options.defaults?.timeout }
        : {}),
      ...(options.defaults?.memorySize || lambdaConfig.memorySize
        ? { memorySize: lambdaConfig.memorySize ?? options.defaults?.memorySize }
        : {}),
    } as FunctionConfig;
  }

  return functions;
}

function generateFunctionName(method: string, path: string): string {
  const cleanPath = path
    .replace(/^\//, '')
    .replace(/\//g, '_')
    .replace(/[{}]/g, '')
    .replace(/-/g, '_');
  return `${method.toLowerCase()}_${cleanPath || 'root'}`;
}

export function generateApiPlugins(): string[] {
  return ['serverless-offline'];
}

export function generateApiCustom(): Record<string, unknown> {
  return {
    'serverless-offline': {
      httpPort: 3001,
      lambdaPort: 3002,
    },
  };
}

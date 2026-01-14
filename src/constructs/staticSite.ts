import type { StaticSiteOptions, StaticSiteResult, CloudFormationResource, DomainConfig } from '../types.js';

export function staticSite(options: StaticSiteOptions): StaticSiteResult {
  return { _type: 'staticSite', options };
}

function getDomainConfig(options: StaticSiteOptions): DomainConfig | null {
  if (options.domain) return options.domain;
  // Legacy support
  if (options.customDomain && options.certificateArn) {
    return { domain: options.customDomain, certificateArn: options.certificateArn };
  }
  return null;
}

export function generateStaticSiteResources(
  name: string,
  options: StaticSiteOptions
): Record<string, CloudFormationResource> {
  const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
  const bucketName = `${pascalName}Bucket`;
  const oacName = `${pascalName}OAC`;
  const distributionName = `${pascalName}Distribution`;
  const policyName = `${pascalName}BucketPolicy`;
  const domainConfig = getDomainConfig(options);

  const resources: Record<string, CloudFormationResource> = {
    [bucketName]: {
      Type: 'AWS::S3::Bucket',
      Properties: {
        BucketName: { 'Fn::Sub': `\${AWS::StackName}-${name}-\${AWS::AccountId}` },
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
      },
    },
    [oacName]: {
      Type: 'AWS::CloudFront::OriginAccessControl',
      Properties: {
        OriginAccessControlConfig: {
          Name: { 'Fn::Sub': `\${AWS::StackName}-${name}-oac` },
          OriginAccessControlOriginType: 's3',
          SigningBehavior: 'always',
          SigningProtocol: 'sigv4',
        },
      },
    },
    [policyName]: {
      Type: 'AWS::S3::BucketPolicy',
      Properties: {
        Bucket: { Ref: bucketName },
        PolicyDocument: {
          Statement: [
            {
              Effect: 'Allow',
              Principal: { Service: 'cloudfront.amazonaws.com' },
              Action: 's3:GetObject',
              Resource: { 'Fn::Sub': `\${${bucketName}.Arn}/*` },
              Condition: {
                StringEquals: {
                  'AWS:SourceArn': {
                    'Fn::Sub': `arn:aws:cloudfront::\${AWS::AccountId}:distribution/\${${distributionName}}`,
                  },
                },
              },
            },
          ],
        },
      },
      DependsOn: [distributionName],
    },
    [distributionName]: {
      Type: 'AWS::CloudFront::Distribution',
      Properties: {
        DistributionConfig: {
          Enabled: true,
          DefaultRootObject: 'index.html',
          Origins: [
            {
              Id: 's3Origin',
              DomainName: { 'Fn::GetAtt': [bucketName, 'RegionalDomainName'] },
              S3OriginConfig: { OriginAccessIdentity: '' },
              OriginAccessControlId: { Ref: oacName },
            },
          ],
          DefaultCacheBehavior: {
            TargetOriginId: 's3Origin',
            ViewerProtocolPolicy: 'redirect-to-https',
            CachePolicyId: '658327ea-f89d-4fab-a63d-7e88639e58f6', // CachingOptimized
            Compress: options.cacheBehavior?.compress ?? true,
          },
          CustomErrorResponses: [
            { ErrorCode: 403, ResponseCode: 200, ResponsePagePath: '/index.html' },
            { ErrorCode: 404, ResponseCode: 200, ResponsePagePath: '/index.html' },
          ],
          ...(domainConfig
            ? {
                Aliases: [domainConfig.domain],
                ViewerCertificate: {
                  AcmCertificateArn: domainConfig.certificateArn,
                  SslSupportMethod: 'sni-only',
                  MinimumProtocolVersion: 'TLSv1.2_2021',
                },
              }
            : {
                ViewerCertificate: { CloudFrontDefaultCertificate: true },
              }),
        },
      },
    },
  };

  // Add Route53 record if hostedZoneId provided
  if (domainConfig?.hostedZoneId) {
    resources[`${pascalName}DnsRecord`] = {
      Type: 'AWS::Route53::RecordSet',
      Properties: {
        HostedZoneId: domainConfig.hostedZoneId,
        Name: domainConfig.domain,
        Type: 'A',
        AliasTarget: {
          DNSName: { 'Fn::GetAtt': [distributionName, 'DomainName'] },
          HostedZoneId: 'Z2FDTNDATAQYW2', // CloudFront hosted zone ID (constant)
          EvaluateTargetHealth: false,
        },
      },
    };
  }

  return resources;
}

export function generateStaticSitePlugins(): string[] {
  return ['serverless-s3-sync', 'serverless-cloudfront-invalidate'];
}

export function generateStaticSiteCustom(
  name: string,
  options: StaticSiteOptions
): Record<string, unknown> {
  const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
  return {
    s3Sync: [
      {
        bucketNameKey: `${pascalName}BucketName`,
        localDir: `${options.path}/${options.buildOutput}`,
      },
    ],
    cloudfrontInvalidate: [
      {
        distributionIdKey: `${pascalName}DistributionId`,
        items: ['/*'],
      },
    ],
  };
}

export function generateStaticSiteOutputs(name: string): Record<string, { Value: unknown }> {
  const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
  return {
    [`${pascalName}BucketName`]: { Value: { Ref: `${pascalName}Bucket` } },
    [`${pascalName}DistributionId`]: { Value: { Ref: `${pascalName}Distribution` } },
    [`${pascalName}DistributionUrl`]: { Value: { 'Fn::GetAtt': [`${pascalName}Distribution`, 'DomainName'] } },
  };
}

import type { CloudFormationResource, IamStatement } from '../types.js';

export interface SesOptions {
  domain: string;
  verifyDomain?: boolean; // Creates Route53 records for verification
  hostedZoneId?: string;
}

export interface SesResult {
  _type: 'ses';
  options: SesOptions;
}

export function ses(options: SesOptions): SesResult {
  return { _type: 'ses', options };
}

export function generateSesResources(
  options: SesOptions
): Record<string, CloudFormationResource> {
  const resources: Record<string, CloudFormationResource> = {
    SesEmailIdentity: {
      Type: 'AWS::SES::EmailIdentity',
      Properties: {
        EmailIdentity: options.domain,
      },
    },
  };

  // Add DKIM and verification records if hosted zone provided
  if (options.verifyDomain && options.hostedZoneId) {
    // SES provides DKIM tokens that need to be added as CNAME records
    // This creates the Route53 records for domain verification
    for (let i = 1; i <= 3; i++) {
      resources[`SesDkimRecord${i}`] = {
        Type: 'AWS::Route53::RecordSet',
        Properties: {
          HostedZoneId: options.hostedZoneId,
          Name: {
            'Fn::GetAtt': ['SesEmailIdentity', `DkimDNSTokenName${i}`],
          },
          Type: 'CNAME',
          TTL: '300',
          ResourceRecords: [
            { 'Fn::GetAtt': ['SesEmailIdentity', `DkimDNSTokenValue${i}`] },
          ],
        },
      };
    }
  }

  return resources;
}

export function generateSesIamStatements(email?: SesResult): IamStatement[] {
  if (!email) return [];

  return [
    {
      Effect: 'Allow',
      Action: ['ses:SendEmail', 'ses:SendRawEmail', 'ses:SendTemplatedEmail'],
      Resource: {
        'Fn::Sub': `arn:aws:ses:\${AWS::Region}:\${AWS::AccountId}:identity/${email.options.domain}`,
      },
    },
  ];
}

export function generateSesEnv(email?: SesResult): Record<string, string> {
  if (!email) return {};

  return {
    SES_FROM_DOMAIN: email.options.domain,
  };
}

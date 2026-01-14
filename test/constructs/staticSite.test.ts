import { describe, it, expect } from 'vitest';
import { staticSite, generateStaticSiteResources, generateStaticSitePlugins, generateStaticSiteCustom, generateStaticSiteOutputs } from '../../src/constructs/staticSite.js';

describe('staticSite', () => {
  it('creates a static site result', () => {
    const result = staticSite({ path: 'apps/web', buildOutput: '.dist' });
    expect(result._type).toBe('staticSite');
    expect(result.options.path).toBe('apps/web');
    expect(result.options.buildOutput).toBe('.dist');
  });

  it('includes domain config when provided', () => {
    const result = staticSite({
      path: 'apps/web',
      buildOutput: '.dist',
      domain: {
        domain: 'www.example.com',
        certificateArn: 'arn:aws:acm:us-east-1:123:certificate/abc',
        hostedZoneId: 'Z123',
      },
    });
    expect(result.options.domain?.domain).toBe('www.example.com');
    expect(result.options.domain?.hostedZoneId).toBe('Z123');
  });
});

describe('generateStaticSiteResources', () => {
  it('generates S3 bucket resource', () => {
    const resources = generateStaticSiteResources('web', { path: 'apps/web', buildOutput: '.dist' });
    expect(resources.WebBucket).toBeDefined();
    expect(resources.WebBucket.Type).toBe('AWS::S3::Bucket');
    expect(resources.WebBucket.Properties.PublicAccessBlockConfiguration).toEqual({
      BlockPublicAcls: true,
      BlockPublicPolicy: true,
      IgnorePublicAcls: true,
      RestrictPublicBuckets: true,
    });
  });

  it('generates CloudFront distribution', () => {
    const resources = generateStaticSiteResources('web', { path: 'apps/web', buildOutput: '.dist' });
    expect(resources.WebDistribution).toBeDefined();
    expect(resources.WebDistribution.Type).toBe('AWS::CloudFront::Distribution');
    expect(resources.WebDistribution.Properties.DistributionConfig.Enabled).toBe(true);
    expect(resources.WebDistribution.Properties.DistributionConfig.DefaultRootObject).toBe('index.html');
  });

  it('generates OAC for secure S3 access', () => {
    const resources = generateStaticSiteResources('web', { path: 'apps/web', buildOutput: '.dist' });
    expect(resources.WebOAC).toBeDefined();
    expect(resources.WebOAC.Type).toBe('AWS::CloudFront::OriginAccessControl');
  });

  it('generates bucket policy', () => {
    const resources = generateStaticSiteResources('web', { path: 'apps/web', buildOutput: '.dist' });
    expect(resources.WebBucketPolicy).toBeDefined();
    expect(resources.WebBucketPolicy.Type).toBe('AWS::S3::BucketPolicy');
    expect(resources.WebBucketPolicy.DependsOn).toContain('WebDistribution');
  });

  it('uses CloudFront default certificate when no domain', () => {
    const resources = generateStaticSiteResources('web', { path: 'apps/web', buildOutput: '.dist' });
    const config = resources.WebDistribution.Properties.DistributionConfig as Record<string, unknown>;
    expect(config.ViewerCertificate).toEqual({ CloudFrontDefaultCertificate: true });
  });

  it('configures custom domain with ACM certificate', () => {
    const resources = generateStaticSiteResources('web', {
      path: 'apps/web',
      buildOutput: '.dist',
      domain: {
        domain: 'www.example.com',
        certificateArn: 'arn:aws:acm:us-east-1:123:certificate/abc',
      },
    });
    const config = resources.WebDistribution.Properties.DistributionConfig as Record<string, unknown>;
    expect(config.Aliases).toEqual(['www.example.com']);
    expect((config.ViewerCertificate as Record<string, unknown>).AcmCertificateArn).toBe('arn:aws:acm:us-east-1:123:certificate/abc');
  });

  it('creates Route53 record when hostedZoneId provided', () => {
    const resources = generateStaticSiteResources('web', {
      path: 'apps/web',
      buildOutput: '.dist',
      domain: {
        domain: 'www.example.com',
        certificateArn: 'arn:aws:acm:us-east-1:123:certificate/abc',
        hostedZoneId: 'Z123ABC',
      },
    });
    expect(resources.WebDnsRecord).toBeDefined();
    expect(resources.WebDnsRecord.Type).toBe('AWS::Route53::RecordSet');
    expect(resources.WebDnsRecord.Properties.HostedZoneId).toBe('Z123ABC');
    expect(resources.WebDnsRecord.Properties.Name).toBe('www.example.com');
    expect(resources.WebDnsRecord.Properties.Type).toBe('A');
  });

  it('uses PascalCase for resource names', () => {
    const resources = generateStaticSiteResources('adminDashboard', { path: 'apps/admin', buildOutput: 'dist' });
    expect(resources.AdminDashboardBucket).toBeDefined();
    expect(resources.AdminDashboardDistribution).toBeDefined();
  });
});

describe('generateStaticSitePlugins', () => {
  it('returns required plugins', () => {
    const plugins = generateStaticSitePlugins();
    expect(plugins).toContain('serverless-s3-sync');
    expect(plugins).toContain('serverless-cloudfront-invalidate');
  });
});

describe('generateStaticSiteCustom', () => {
  it('generates s3Sync configuration', () => {
    const custom = generateStaticSiteCustom('web', { path: 'apps/web', buildOutput: '.dist' });
    expect(custom.s3Sync).toEqual([
      { bucketNameKey: 'WebBucketName', localDir: 'apps/web/.dist' },
    ]);
  });

  it('generates cloudfront invalidation configuration', () => {
    const custom = generateStaticSiteCustom('web', { path: 'apps/web', buildOutput: '.dist' });
    expect(custom.cloudfrontInvalidate).toEqual([
      { distributionIdKey: 'WebDistributionId', items: ['/*'] },
    ]);
  });
});

describe('generateStaticSiteOutputs', () => {
  it('generates bucket name output with correct format', () => {
    const outputs = generateStaticSiteOutputs('web');
    expect(outputs.WebBucketName).toEqual({ Value: { Ref: 'WebBucket' } });
  });

  it('generates distribution ID output with correct format', () => {
    const outputs = generateStaticSiteOutputs('web');
    expect(outputs.WebDistributionId).toEqual({ Value: { Ref: 'WebDistribution' } });
  });

  it('generates distribution URL output with correct format', () => {
    const outputs = generateStaticSiteOutputs('web');
    expect(outputs.WebDistributionUrl).toEqual({
      Value: { 'Fn::GetAtt': ['WebDistribution', 'DomainName'] },
    });
  });

  it('does not include Type property (outputs are not resources)', () => {
    const outputs = generateStaticSiteOutputs('web');
    expect((outputs.WebBucketName as any).Type).toBeUndefined();
  });
});

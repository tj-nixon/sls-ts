import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getLocalEnvTemplate } from '../src/env.js';
import { api } from '../src/constructs/api.js';
import { cognitoAuth } from '../src/constructs/cognitoAuth.js';
import { staticSite } from '../src/constructs/staticSite.js';

describe('getLocalEnvTemplate', () => {
  it('includes API URL for local development', () => {
    const config = {
      app: 'my-app',
      api: api({ routes: { 'GET /': 'handler.handler' } }),
      sites: { web: staticSite({ path: 'apps/web', buildOutput: '.dist' }) },
    };
    const template = getLocalEnvTemplate(config);
    expect(template).toContain('VITE_API_URL=http://localhost:3001');
    expect(template).toContain('NEXT_PUBLIC_API_URL=http://localhost:3001');
  });

  it('uses custom API port when provided', () => {
    const config = {
      app: 'my-app',
      api: api({ routes: { 'GET /': 'handler.handler' } }),
      sites: { web: staticSite({ path: 'apps/web', buildOutput: '.dist' }) },
    };
    const template = getLocalEnvTemplate(config, 4000);
    expect(template).toContain('VITE_API_URL=http://localhost:4000');
  });

  it('includes local auth placeholders when auth configured', () => {
    const config = {
      app: 'my-app',
      auth: cognitoAuth({ emailLogin: true }),
      sites: { web: staticSite({ path: 'apps/web', buildOutput: '.dist' }) },
    };
    const template = getLocalEnvTemplate(config);
    expect(template).toContain('VITE_USER_POOL_ID=local_user_pool');
    expect(template).toContain('VITE_USER_POOL_CLIENT_ID=local_client');
    expect(template).toContain('NEXT_PUBLIC_USER_POOL_ID=local_user_pool');
    expect(template).toContain('NEXT_PUBLIC_USER_POOL_CLIENT_ID=local_client');
  });

  it('includes stage variable', () => {
    const config = {
      app: 'my-app',
      sites: { web: staticSite({ path: 'apps/web', buildOutput: '.dist' }) },
    };
    const template = getLocalEnvTemplate(config);
    expect(template).toContain('VITE_STAGE=local');
    expect(template).toContain('NEXT_PUBLIC_STAGE=local');
  });

  it('does not include API URL when no API configured', () => {
    const config = {
      app: 'my-app',
      sites: { web: staticSite({ path: 'apps/web', buildOutput: '.dist' }) },
    };
    const template = getLocalEnvTemplate(config);
    expect(template).not.toContain('VITE_API_URL');
  });

  it('does not include auth vars when no auth configured', () => {
    const config = {
      app: 'my-app',
      sites: { web: staticSite({ path: 'apps/web', buildOutput: '.dist' }) },
    };
    const template = getLocalEnvTemplate(config);
    expect(template).not.toContain('VITE_USER_POOL_ID');
  });
});

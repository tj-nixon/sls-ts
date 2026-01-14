import { describe, it, expect } from 'vitest';
import { ssm, resolveSsmRef } from '../src/ssm.js';

describe('ssm', () => {
  it('creates an SSM reference', () => {
    const ref = ssm('/myapp/prod/api-key');
    expect(ref._type).toBe('ssm');
    expect(ref.path).toBe('/myapp/prod/api-key');
  });

  it('defaults to decrypt=true', () => {
    const ref = ssm('/myapp/prod/api-key');
    expect(ref.decrypt).toBe(true);
  });

  it('allows disabling decryption', () => {
    const ref = ssm('/myapp/prod/config', false);
    expect(ref.decrypt).toBe(false);
  });
});

describe('resolveSsmRef', () => {
  it('generates SSM variable syntax with decryption', () => {
    const ref = ssm('/myapp/prod/api-key');
    const result = resolveSsmRef(ref);
    expect(result).toBe('${ssm:/myapp/prod/api-key~true}');
  });

  it('generates SSM variable syntax without decryption suffix', () => {
    const ref = ssm('/myapp/prod/config', false);
    const result = resolveSsmRef(ref);
    expect(result).toBe('${ssm:/myapp/prod/config}');
  });

  it('handles complex paths', () => {
    const ref = ssm('/my-app/production/secrets/database-url');
    const result = resolveSsmRef(ref);
    expect(result).toBe('${ssm:/my-app/production/secrets/database-url~true}');
  });
});

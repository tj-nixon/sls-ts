import type { SsmRef } from './types.js';

/**
 * Reference an SSM Parameter Store value
 * @param path - SSM parameter path (e.g., '/myapp/prod/api-key')
 * @param decrypt - Whether to decrypt SecureString parameters (default: true)
 */
export function ssm(path: string, decrypt = true): SsmRef {
  return { _type: 'ssm', path, decrypt };
}

export function resolveSsmRef(ref: SsmRef): string {
  const suffix = ref.decrypt !== false ? '~true' : '';
  return `\${ssm:${ref.path}${suffix}}`;
}

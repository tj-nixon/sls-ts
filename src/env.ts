import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execSync } from 'node:child_process';
import type { SlsKitConfig } from './types.js';

export interface EnvFileOptions {
  stage: string;
  apiPort?: number;
  region?: string;
}

interface StackOutputs {
  apiUrl?: string;
  userPoolId?: string;
  userPoolClientId?: string;
  websocketUrl?: string;
  [key: string]: string | undefined;
}

function getStackOutputs(stage: string): StackOutputs {
  try {
    const result = execSync(`npx osls info --stage ${stage} --verbose`, {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const outputs: StackOutputs = {};

    // Parse osls info output for Stack Outputs section
    const lines = result.split('\n');
    let inOutputs = false;

    for (const line of lines) {
      if (line.includes('Stack Outputs:')) {
        inOutputs = true;
        continue;
      }
      if (inOutputs && line.trim() === '') {
        break;
      }
      if (inOutputs) {
        // Format: "  KeyName: value"
        const match = line.match(/^\s+(\w+):\s+(.+)$/);
        if (match) {
          const [, key, value] = match;
          if (key === 'HttpApiUrl' || key === 'ServiceEndpoint') {
            outputs.apiUrl = value;
          } else if (key === 'UserPoolId') {
            outputs.userPoolId = value;
          } else if (key === 'UserPoolClientId') {
            outputs.userPoolClientId = value;
          } else if (key === 'WebSocketUrl') {
            outputs.websocketUrl = value;
          } else {
            outputs[key] = value;
          }
        }
      }
    }

    return outputs;
  } catch {
    return {};
  }
}

export function generateEnvFiles(config: SlsKitConfig, options: EnvFileOptions): void {
  const { stage, apiPort = 3001, region = 'us-east-1' } = options;
  const isLocal = stage === 'local' || stage === 'dev';

  if (!config.sites) return;

  // For deployed stages, fetch real values from CloudFormation
  const outputs = isLocal ? {} : getStackOutputs(stage);

  for (const [, site] of Object.entries(config.sites)) {
    const envVars: Record<string, string> = {};

    // API URL
    if (config.api) {
      if (isLocal) {
        envVars.VITE_API_URL = `http://localhost:${apiPort}`;
        envVars.NEXT_PUBLIC_API_URL = `http://localhost:${apiPort}`;
      } else if (config.api.options.domain) {
        envVars.VITE_API_URL = `https://${config.api.options.domain.domain}`;
        envVars.NEXT_PUBLIC_API_URL = `https://${config.api.options.domain.domain}`;
      } else if (outputs.apiUrl) {
        envVars.VITE_API_URL = outputs.apiUrl;
        envVars.NEXT_PUBLIC_API_URL = outputs.apiUrl;
      } else {
        console.warn(`Warning: Could not get API URL for stage ${stage}. Deploy first or check stack status.`);
        return;
      }
    }

    // Cognito
    if (config.auth) {
      if (isLocal) {
        envVars.VITE_USER_POOL_ID = 'local_user_pool';
        envVars.VITE_USER_POOL_CLIENT_ID = 'local_client';
        envVars.NEXT_PUBLIC_USER_POOL_ID = 'local_user_pool';
        envVars.NEXT_PUBLIC_USER_POOL_CLIENT_ID = 'local_client';
      } else if (outputs.userPoolId && outputs.userPoolClientId) {
        envVars.VITE_USER_POOL_ID = outputs.userPoolId;
        envVars.VITE_USER_POOL_CLIENT_ID = outputs.userPoolClientId;
        envVars.NEXT_PUBLIC_USER_POOL_ID = outputs.userPoolId;
        envVars.NEXT_PUBLIC_USER_POOL_CLIENT_ID = outputs.userPoolClientId;
        envVars.VITE_COGNITO_REGION = region;
        envVars.NEXT_PUBLIC_COGNITO_REGION = region;
      } else {
        console.warn(`Warning: Could not get Cognito IDs for stage ${stage}. Deploy first or check stack status.`);
        return;
      }
    }

    // WebSocket
    if (config.websocket && outputs.websocketUrl) {
      envVars.VITE_WEBSOCKET_URL = outputs.websocketUrl;
      envVars.NEXT_PUBLIC_WEBSOCKET_URL = outputs.websocketUrl;
    }

    // Stage
    envVars.VITE_STAGE = stage;
    envVars.NEXT_PUBLIC_STAGE = stage;

    const envContent = Object.entries(envVars)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n');

    const envPath = resolve(process.cwd(), site.options.path, `.env.${stage}`);
    writeFileSync(envPath, envContent + '\n');
    console.log(`Generated: ${envPath}`);
  }
}

export function getLocalEnvTemplate(config: SlsKitConfig, apiPort = 3001): string {
  const lines: string[] = [];

  if (config.api) {
    lines.push(`VITE_API_URL=http://localhost:${apiPort}`);
    lines.push(`NEXT_PUBLIC_API_URL=http://localhost:${apiPort}`);
  }

  if (config.auth) {
    lines.push('VITE_USER_POOL_ID=local_user_pool');
    lines.push('VITE_USER_POOL_CLIENT_ID=local_client');
    lines.push('NEXT_PUBLIC_USER_POOL_ID=local_user_pool');
    lines.push('NEXT_PUBLIC_USER_POOL_CLIENT_ID=local_client');
  }

  lines.push('VITE_STAGE=local');
  lines.push('NEXT_PUBLIC_STAGE=local');

  return lines.join('\n');
}

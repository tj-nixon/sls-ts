#!/usr/bin/env node

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { generate, resolveConfig } from './generator.js';
import { generateEnvFiles } from './env.js';
import type { StageConfig, SlsKitConfig } from './types.js';

const CONFIG_FILES = ['infra/config.ts', 'infra/config.js', 'sls-ts.config.ts', 'sls-ts.config.js'];

async function findConfig(): Promise<string | null> {
  for (const file of CONFIG_FILES) {
    const path = resolve(process.cwd(), file);
    if (existsSync(path)) return path;
  }
  return null;
}

async function loadConfig(configPath: string): Promise<StageConfig> {
  if (configPath.endsWith('.ts')) {
    const ts = await import('typescript');
    const source = readFileSync(configPath, 'utf-8');
    const result = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    });

    const tempPath = configPath.replace(/\.ts$/, '.tmp.mjs');
    writeFileSync(tempPath, result.outputText);

    try {
      const module = await import(pathToFileURL(tempPath).href);
      return module.default;
    } finally {
      if (existsSync(tempPath)) {
        const { unlinkSync } = await import('node:fs');
        unlinkSync(tempPath);
      }
    }
  }

  const module = await import(pathToFileURL(configPath).href);
  return module.default;
}

function parseArgs(args: string[]): Record<string, string | undefined> {
  const parsed: Record<string, string | undefined> = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const key = args[i].slice(2);
      parsed[key] = args[i + 1]?.startsWith('--') ? undefined : args[++i];
    }
  }
  return parsed;
}

function runServerless(args: string[]): Promise<number> {
  return new Promise((resolve) => {
    const proc = spawn('npx', ['osls', ...args], {
      stdio: 'inherit',
      shell: true,
    });
    proc.on('close', (code) => resolve(code ?? 0));
  });
}

function runNpm(args: string[]): Promise<number> {
  return new Promise((resolve) => {
    const proc = spawn('npm', args, {
      stdio: 'inherit',
      shell: true,
    });
    proc.on('close', (code) => resolve(code ?? 0));
  });
}

function getRequiredPlugins(): string[] {
  return [
    'serverless-esbuild',
    'serverless-offline',
    'serverless-dynamodb',
    'serverless-s3-sync',
    'serverless-cloudfront-invalidate',
  ];
}

function generateYaml(config: SlsKitConfig, outputPath: string): void {
  const yaml = generate(config);
  writeFileSync(outputPath, yaml);
  console.log(`Generated: ${outputPath}`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === '--help' || command === '-h') {
    console.log(`
sls-ts - Type-safe Serverless Framework configuration

Commands:
  init        Install required plugins based on your config
  dev         Generate config + start local development
  deploy      Generate config + deploy to AWS
  remove      Remove deployed stack from AWS
  generate    Generate serverless.yml only
  env         Generate .env files for frontend apps

Usage:
  npx sls-ts init                   # Install required plugins
  
  npx sls-ts dev                    # Local dev (stage: local)
  npx sls-ts dev --stage dev        # Local dev with custom stage
  
  npx sls-ts deploy --stage prod    # Deploy to production
  npx sls-ts deploy --stage prod --profile prod-account
  
  npx sls-ts remove --stage staging # Remove staging stack
  
  npx sls-ts generate --stage prod  # Generate serverless.yml only
  npx sls-ts env --stage local      # Generate frontend .env files

Options:
  --stage     Deployment stage (default: local for dev, dev for others)
  --profile   AWS profile to use
  --config    Path to config file
  --output    Output path for serverless.yml
`);
    process.exit(command ? 0 : 1);
  }

  const opts = parseArgs(args.slice(1));
  const stage = opts.stage ?? (command === 'dev' ? 'local' : 'dev');
  const outputPath = opts.output
    ? resolve(process.cwd(), opts.output)
    : resolve(process.cwd(), 'serverless.yml');

  const profile = opts.profile;
  const profileArgs = profile ? ['--aws-profile', profile] : [];

  // Commands that don't need config
  if (command === 'remove') {
    console.log(`Removing stack (stage: ${stage})...`);
    const code = await runServerless(['remove', '--stage', stage, ...profileArgs]);
    process.exit(code);
  }

  // Find and load config
  let configPath = opts.config ? resolve(process.cwd(), opts.config) : await findConfig();
  if (!configPath) {
    console.error('Error: No config file found. Create infra/config.ts or sls-ts.config.ts');
    process.exit(1);
  }
  if (!existsSync(configPath)) {
    console.error(`Error: Config file not found: ${configPath}`);
    process.exit(1);
  }

  console.log(`Loading config from: ${configPath} (stage: ${stage})`);
  const stageConfig = await loadConfig(configPath);
  const config = resolveConfig(stageConfig, stage);

  if (command === 'init') {
    const plugins = getRequiredPlugins();

    console.log('Installing osls and plugins:');
    console.log('  - osls');
    plugins.forEach((p) => console.log(`  - ${p}`));
    console.log('');

    const code = await runNpm(['install', '--save-dev', 'osls', ...plugins]);
    if (code === 0) {
      console.log('\n✓ Done. Run `npx sls-ts dev` to start.');
    }
    process.exit(code);
  } else if (command === 'generate') {
    generateYaml(config, outputPath);
  } else if (command === 'env') {
    const apiPort = opts.port ? parseInt(opts.port, 10) : 3001;
    generateEnvFiles(config, { stage, apiPort });
  } else if (command === 'dev') {
    // Generate serverless.yml
    generateYaml(config, outputPath);

    // Generate frontend env files
    if (config.sites) {
      const apiPort = opts.port ? parseInt(opts.port, 10) : 3001;
      generateEnvFiles(config, { stage, apiPort });
    }

    // Start serverless offline
    console.log('\nStarting local development server...');
    const code = await runServerless(['offline', 'start', '--stage', stage, ...profileArgs]);
    process.exit(code);
  } else if (command === 'deploy') {
    // Generate serverless.yml
    generateYaml(config, outputPath);

    // Deploy
    console.log(`\nDeploying to ${stage}...`);
    const code = await runServerless(['deploy', '--stage', stage, ...profileArgs]);
    process.exit(code);
  } else {
    console.error(`Unknown command: ${command}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});

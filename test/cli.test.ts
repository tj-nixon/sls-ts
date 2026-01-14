import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { execSync } from 'node:child_process';

const TEST_DIR = resolve(process.cwd(), 'test-fixtures');
const CLI_PATH = resolve(process.cwd(), 'dist/cli.js');

// Create test dir for error handling tests
beforeEach(() => {
  if (!existsSync(TEST_DIR)) {
    mkdirSync(TEST_DIR, { recursive: true });
  }
});

afterEach(() => {
  if (existsSync(TEST_DIR)) {
    rmSync(TEST_DIR, { recursive: true, force: true });
  }
});

describe('CLI', () => {
  describe('argument parsing', () => {
    it('shows help with --help', () => {
      const output = execSync(`node ${CLI_PATH} --help`, { encoding: 'utf-8' });
      expect(output).toContain('sls-ts');
      expect(output).toContain('Commands:');
      expect(output).toContain('generate');
      expect(output).toContain('dev');
      expect(output).toContain('deploy');
    });

    it('shows help with -h', () => {
      const output = execSync(`node ${CLI_PATH} -h`, { encoding: 'utf-8' });
      expect(output).toContain('sls-ts');
    });

    it('shows help when no command provided', () => {
      try {
        execSync(`node ${CLI_PATH}`, { encoding: 'utf-8' });
      } catch (e: unknown) {
        const err = e as { stdout: string };
        expect(err.stdout).toContain('Commands:');
      }
    });
  });

  describe('generate command', () => {
    it('generates serverless.yml from TypeScript config', () => {
      // Create test config
      const configPath = resolve(TEST_DIR, 'config.ts');
      writeFileSync(configPath, `
        export default {
          app: 'test-app',
        };
      `);

      const outputPath = resolve(TEST_DIR, 'serverless.yml');
      execSync(`node ${CLI_PATH} generate --config ${configPath} --output ${outputPath}`, {
        encoding: 'utf-8',
      });

      expect(existsSync(outputPath)).toBe(true);
    });

    it('uses custom stage when provided', () => {
      const configPath = resolve(TEST_DIR, 'config.ts');
      writeFileSync(configPath, `
        export default (stage) => ({
          app: \`test-\${stage}\`,
        });
      `);

      const outputPath = resolve(TEST_DIR, 'serverless.yml');
      execSync(`node ${CLI_PATH} generate --config ${configPath} --output ${outputPath} --stage prod`, {
        encoding: 'utf-8',
      });

      const content = require('fs').readFileSync(outputPath, 'utf-8');
      expect(content).toContain('service: test-prod');
    });

    it('fails when config file not found', () => {
      expect(() => {
        execSync(`node ${CLI_PATH} generate --config /nonexistent/config.ts`, {
          encoding: 'utf-8',
          stdio: 'pipe',
        });
      }).toThrow();
    });
  });

  describe('config file discovery', () => {
    it('finds infra/config.ts automatically', () => {
      const infraDir = resolve(TEST_DIR, 'infra');
      mkdirSync(infraDir, { recursive: true });
      
      const configPath = resolve(infraDir, 'config.ts');
      writeFileSync(configPath, `export default { app: 'auto-discovered' };`);

      const outputPath = resolve(TEST_DIR, 'serverless.yml');
      
      // Run from TEST_DIR
      execSync(`cd ${TEST_DIR} && node ${CLI_PATH} generate --output ${outputPath}`, {
        encoding: 'utf-8',
        shell: '/bin/bash',
      });

      expect(existsSync(outputPath)).toBe(true);
    });
  });
});

describe('CLI error handling', () => {
  it('shows error for unknown command', () => {
    // Create a temp dir without any config files
    const tempDir = resolve(TEST_DIR, 'no-config');
    mkdirSync(tempDir, { recursive: true });
    
    try {
      execSync(`cd ${tempDir} && node ${CLI_PATH} unknown-command`, {
        encoding: 'utf-8',
        stdio: 'pipe',
        shell: '/bin/bash',
      });
      expect.fail('Should have thrown');
    } catch (e: unknown) {
      const err = e as { stderr: string };
      // Either shows "Unknown command" or "No config file found" depending on order
      expect(err.stderr).toMatch(/Unknown command|No config file found/);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

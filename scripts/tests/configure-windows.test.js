import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { configureWindows, windowsProfile } from '../configure-windows.mjs';

describe('Windows cloud profile', () => {
  it('routes multimodal and text models separately and keeps permissions explicit', () => {
    const profile = windowsProfile({
      workspaceId: 'workspace_123',
      qwenCli: resolve('qwen.js'),
      nodePath: process.execPath,
      workspace: resolve('workspace'),
    });
    expect(profile.realtimeEndpoint).toBe(
      'wss://workspace_123.cn-beijing.maas.aliyuncs.com/api-ws/v1/realtime',
    );
    expect(profile.backends[0].args).toContain('deepseek-flash');
    expect(profile.backends[0].args).toContain('--acp');
    expect(profile.permissionMode).toBe('ask');
    expect(profile.memory.updater.apiKeyEnv).toBe('DEEPSEEK_API_KEY');
    expect(() =>
      windowsProfile({
        workspaceId: 'host/path',
        qwenCli: resolve('qwen.js'),
        nodePath: process.execPath,
        workspace: resolve('workspace'),
      }),
    ).toThrow();
  });
  it('writes no credentials and refuses to overwrite an existing profile', () => {
    const root = mkdtempSync(join(tmpdir(), 'flowpilot-profile-'));
    try {
      const cli = join(root, 'qwen.js');
      writeFileSync(cli, '');
      const env = {
        ALIYUN_WORKSPACE_ID: 'workspace_123',
        DASHSCOPE_API_KEY: 'fixture-ali-secret',
        DEEPSEEK_API_KEY: 'fixture-deepseek-secret',
        QWEN_CODE_CLI: cli,
        QWEN_LIVE_HARNESS_DATA_DIR: join(root, 'data'),
        FLOWPILOT_WORKSPACE: join(root, 'work'),
      };
      configureWindows(env);
      const path = join(root, 'data/config.json'),
        text = readFileSync(path, 'utf8');
      expect(text).not.toContain('fixture-ali-secret');
      expect(text).not.toContain('fixture-deepseek-secret');
      expect(JSON.parse(text).backends[0].env.QWEN_HOME).toBe(
        join(root, 'data/qwen-code'),
      );
      expect(() => configureWindows(env)).toThrow(/already exists/);
      expect(readFileSync(path, 'utf8')).toBe(text);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

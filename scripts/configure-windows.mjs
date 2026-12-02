import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function windowsProfile({ workspaceId, qwenCli, nodePath, workspace }) {
  if (!/^[A-Za-z0-9_-]{4,128}$/u.test(workspaceId ?? ''))
    throw new Error('Set ALIYUN_WORKSPACE_ID to your Beijing workspace ID.');
  if (
    !isAbsolute(qwenCli ?? '') ||
    !isAbsolute(nodePath ?? '') ||
    !isAbsolute(workspace ?? '')
  )
    throw new Error(
      'Node, Qwen Code CLI and workspace paths must be absolute.',
    );
  return {
    language: 'zh-CN',
    permissionMode: 'ask',
    shortcut: 'Control+E',
    realtimeModel: 'qwen3.8-omni-flash-realtime',
    realtimeEndpoint: `wss://${workspaceId}.cn-beijing.maas.aliyuncs.com/api-ws/v1/realtime`,
    defaultCwd: workspace,
    backends: [
      {
        name: 'deepseek',
        kind: 'acp',
        command: nodePath,
        args: [
          qwenCli,
          '--acp',
          '--bare',
          '--auth-type',
          'openai',
          '--model',
          'deepseek-flash',
          '--openai-base-url',
          'https://api.deepseek.com',
          '--approval-mode',
          'default',
          '--no-telemetry',
          '--chat-recording=false',
        ],
        env: {},
        isDefault: true,
      },
    ],
    memory: {
      enabled: true,
      retrieve: { useVector: false },
      observer: { enabled: false },
      updater: {
        model: 'deepseek-flash',
        baseUrl: 'https://api.deepseek.com',
        apiKeyEnv: 'DEEPSEEK_API_KEY',
      },
    },
    visualInput: { source: 'screen', mode: 'on-demand' },
  };
}

export function configureWindows(env = process.env) {
  const root = dirname(dirname(fileURLToPath(import.meta.url)));
  const data = resolve(
    env.QWEN_LIVE_HARNESS_DATA_DIR || join(root, '.flowpilot'),
  );
  const qwenCli = resolve(
    env.QWEN_CODE_CLI ||
      join(
        root,
        '.windows-tools/node_modules/@qwen-code/qwen-code/cli-entry.js',
      ),
  );
  if (!env.DASHSCOPE_API_KEY || !env.DEEPSEEK_API_KEY)
    throw new Error(
      'Set DASHSCOPE_API_KEY and DEEPSEEK_API_KEY locally before configuration.',
    );
  if (!existsSync(qwenCli))
    throw new Error('Install project-local Qwen Code or set QWEN_CODE_CLI.');
  const configPath = join(data, 'config.json');
  if (existsSync(configPath))
    throw new Error(
      'Configuration already exists; edit it instead of overwriting.',
    );
  const workspace = resolve(env.FLOWPILOT_WORKSPACE || join(root, 'workspace'));
  const profile = windowsProfile({
    workspaceId: env.ALIYUN_WORKSPACE_ID,
    qwenCli,
    nodePath: process.execPath,
    workspace,
  });
  profile.backends[0].env.QWEN_HOME = join(data, 'qwen-code');
  // Keys are inherited through the environment, never written to this profile.
  mkdirSync(data, { recursive: true, mode: 0o700 });
  mkdirSync(workspace, { recursive: true });
  writeFileSync(configPath, JSON.stringify(profile, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  });
  console.log(
    'Windows profile created without credentials. Set OPENAI_API_KEY to DEEPSEEK_API_KEY before npm start.',
  );
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  try {
    configureWindows();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

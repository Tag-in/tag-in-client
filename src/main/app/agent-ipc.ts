import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BrowserWindow, ipcMain, safeStorage } from 'electron';
import { z } from 'zod';
import {
  PROVIDER_IDS,
  providerOf,
  providerOfKey,
  type AgentEntry,
  type AgentState,
} from '../../shared/agent/index.ts';
import {
  AGENT_CHANGED_CHANNEL,
  AGENT_CONFIGURE_CHANNEL,
  AGENT_MODELS_CHANNEL,
  AGENT_RESET_CHANNEL,
  AGENT_SEND_CHANNEL,
  AGENT_STATE_CHANNEL,
} from '../../shared/ipc/index.ts';
import {
  listModels,
  openConversation,
  runTurn,
  SYSTEM_PROMPT,
  type AgentTool,
  type Connection,
  type Conversation,
} from '../engine/agent/index.ts';
import { writeAtomic } from '../engine/safe-fs/index.ts';
import { handle } from './ipc.ts';

const PROVIDER = z.enum(PROVIDER_IDS);

const MODEL = z.string().trim().max(200);

const STORED = z.object({
  provider: PROVIDER,
  model: MODEL,
  key: z.string().optional(),
});

const CHANGE = z.strictObject({
  key: z.string().trim().min(1).max(500).nullable().optional(),
  model: MODEL.min(1).optional(),
});

const MESSAGE = z.string().trim().min(1).max(4000);

type Stored = z.infer<typeof STORED>;

const FILE_NAME = 'agent.json';

const DEFAULT_STORED: Stored = { provider: 'tagin-free', model: '' };

const RELAY_URL = process.env.TAGIN_AI_URL ?? 'http://localhost:3000/api/ai';

async function readStored(file: string): Promise<Stored | undefined> {
  try {
    const text = await readFile(file, 'utf8');
    const stored = STORED.parse(JSON.parse(text));

    if (stored.key === undefined) {
      return DEFAULT_STORED;
    }

    return stored;
  } catch {
    return undefined;
  }
}

function encrypt(key: string): string {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('이 컴퓨터에서는 키를 암호화해 저장할 수 없어 키를 저장하지 않았습니다');
  }

  return safeStorage.encryptString(key).toString('base64');
}

function decrypt(stored: string | undefined): string | undefined {
  if (stored === undefined) {
    return undefined;
  }

  return safeStorage.decryptString(Buffer.from(stored, 'base64'));
}

async function storedForKey(key: string, model: string | undefined): Promise<Stored> {
  const provider = providerOfKey(key);

  if (provider === undefined) {
    throw new Error(
      '어느 회사의 키인지 알 수 없습니다. OpenAI, Anthropic, Google Gemini, OpenRouter의 API 키를 넣어 주세요.',
    );
  }

  await listModels({ provider: provider.id, model: '', key }).catch((error: unknown) => {
    const status = (error as { status?: unknown }).status;

    if (status === 401 || status === 403) {
      throw new Error(`${provider.label} 키가 올바르지 않습니다. 키를 다시 확인해 주세요.`);
    }

    throw new Error(
      `${provider.label}에 연결하지 못해 키를 저장하지 않았습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.`,
    );
  });

  return { provider: provider.id, model: model ?? provider.defaultModel, key: encrypt(key) };
}

export async function registerAgent(dataDir: string, tools: readonly AgentTool[]): Promise<void> {
  const file = join(dataDir, FILE_NAME);
  let stored = (await readStored(file)) ?? DEFAULT_STORED;
  let entries: AgentEntry[] = [];
  let conversation: Conversation | undefined;
  let isBusy = false;
  let version = 0;

  function state(): AgentState {
    const settings = {
      provider: stored.provider,
      model: stored.model,
      hasKey: stored.key !== undefined,
    };

    return { version, settings, entries, busy: isBusy };
  }

  function broadcast(): void {
    version += 1;

    const current = state();

    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(AGENT_CHANGED_CHANNEL, current);
    }
  }

  function add(entry: AgentEntry): void {
    const isSameTool = (existing: AgentEntry) =>
      entry.kind === 'tool' && existing.kind === 'tool' && existing.id === entry.id;
    const index = entries.findIndex(isSameTool);

    if (index === -1) {
      entries = [...entries, entry];
    } else {
      entries = entries.map((existing, position) => (position === index ? entry : existing));
    }

    broadcast();
  }

  function connection(): Connection {
    const model = stored.model === '' ? providerOf(stored.provider).defaultModel : stored.model;

    return { provider: stored.provider, model, key: decrypt(stored.key) };
  }

  async function nextStored(change: z.infer<typeof CHANGE>): Promise<Stored> {
    if (change.key === null) {
      return DEFAULT_STORED;
    }

    if (typeof change.key === 'string') {
      return storedForKey(change.key, change.model);
    }

    if (stored.key === undefined) {
      throw new Error('먼저 API 키를 넣어 주세요');
    }

    return { ...stored, model: change.model ?? stored.model };
  }

  function assertIdle(): void {
    if (isBusy) {
      throw new Error('AI가 아직 작업 중입니다');
    }
  }

  handle(ipcMain, AGENT_STATE_CHANNEL, z.tuple([]), state);

  handle(ipcMain, AGENT_CONFIGURE_CHANNEL, z.tuple([CHANGE]), async (change) => {
    assertIdle();

    const next = await nextStored(change);

    await writeAtomic(file, `${JSON.stringify(next, null, 2)}\n`);

    stored = next;
    conversation = undefined;
    broadcast();
  });

  handle(ipcMain, AGENT_MODELS_CHANNEL, z.tuple([]), async () => {
    if (stored.key === undefined) {
      return [];
    }

    return listModels(connection());
  });

  handle(ipcMain, AGENT_RESET_CHANNEL, z.tuple([]), () => {
    assertIdle();

    entries = [];
    conversation = undefined;
    broadcast();
  });

  handle(ipcMain, AGENT_SEND_CHANNEL, z.tuple([MESSAGE]), async (text) => {
    assertIdle();

    isBusy = true;
    add({ kind: 'user', text });

    try {
      conversation ??= openConversation(connection(), {
        system: SYSTEM_PROMPT,
        relayUrl: RELAY_URL,
      });

      await runTurn({ conversation, tools, text, onEntry: add });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      add({ kind: 'error', text: message });
    } finally {
      isBusy = false;
      broadcast();
    }
  });
}

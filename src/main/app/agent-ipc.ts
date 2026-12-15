import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BrowserWindow, ipcMain, safeStorage } from 'electron';
import { z } from 'zod';
import {
  PROVIDER_IDS,
  providerOf,
  type AgentEntry,
  type AgentSettingsChange,
  type AgentState,
  type ProviderId,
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
  keys: z.partialRecord(PROVIDER, z.string()).default({}),
});

const CHANGE = z.strictObject({
  provider: PROVIDER,
  model: MODEL,
  key: z.string().trim().min(1).max(500).nullable().optional(),
});

const MESSAGE = z.string().trim().min(1).max(4000);

type Stored = z.infer<typeof STORED>;

const FILE_NAME = 'agent.json';

const DEFAULT_STORED: Stored = { provider: 'tagin-free', model: '', keys: {} };

const RELAY_URL = process.env.TAGIN_AI_URL ?? 'http://localhost:3000/api/ai';

async function readStored(file: string): Promise<Stored | undefined> {
  try {
    const text = await readFile(file, 'utf8');

    return STORED.parse(JSON.parse(text));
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

function nextKeys(stored: Stored, change: AgentSettingsChange): Stored['keys'] {
  const keys = { ...stored.keys };

  if (change.key === null) {
    delete keys[change.provider];
  }

  if (typeof change.key === 'string') {
    keys[change.provider] = encrypt(change.key);
  }

  return keys;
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
      hasKey: stored.keys[stored.provider] !== undefined,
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

  function connectionFor(provider: ProviderId, model: string): Connection {
    return { provider, model, key: decrypt(stored.keys[provider]) };
  }

  function assertIdle(): void {
    if (isBusy) {
      throw new Error('AI가 아직 작업 중입니다');
    }
  }

  handle(ipcMain, AGENT_STATE_CHANNEL, z.tuple([]), state);

  handle(ipcMain, AGENT_CONFIGURE_CHANNEL, z.tuple([CHANGE]), async (change) => {
    assertIdle();

    const keys = nextKeys(stored, change);
    const next = { provider: change.provider, model: change.model, keys };

    await writeAtomic(file, `${JSON.stringify(next, null, 2)}\n`);

    stored = next;
    conversation = undefined;
    broadcast();
  });

  handle(ipcMain, AGENT_MODELS_CHANNEL, z.tuple([PROVIDER]), (provider) =>
    listModels(connectionFor(provider, '')),
  );

  handle(ipcMain, AGENT_RESET_CHANNEL, z.tuple([]), () => {
    assertIdle();

    entries = [];
    conversation = undefined;
    broadcast();
  });

  handle(ipcMain, AGENT_SEND_CHANNEL, z.tuple([MESSAGE]), async (text) => {
    assertIdle();

    const model = stored.model === '' ? providerOf(stored.provider).defaultModel : stored.model;

    isBusy = true;
    add({ kind: 'user', text });

    try {
      const connection = connectionFor(stored.provider, model);

      conversation ??= openConversation(connection, { system: SYSTEM_PROMPT, relayUrl: RELAY_URL });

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

// ---------------------------------------------------------------------------
// zai-config — first-class Z.ai configuration for the desk AI backend.
//
// The z-ai-web-dev-sdk resolves its credentials from EXACTLY three fixed
// file paths, in this search order:
//
//   1. ./.z-ai-config          (process working directory — project file)
//   2. ~/.z-ai-config          (user home)
//   3. /etc/.z-ai-config       (system — the in-sandbox default)
//
// ZAI.create() takes NO arguments, so there is no in-code override: the only
// way to configure a deployment (outside this sandbox) is the project-level
// .z-ai-config file. This module makes that operator-friendly:
//
//   • ZAI_API_KEY (+ optional ZAI_BASE_URL / ZAI_CHAT_ID / ZAI_USER_ID)
//     in the environment → materialized as ./.z-ai-config at boot, BEFORE
//     the first ZAI.create() call (env wins over any existing file).
//   • A hand-placed ./.z-ai-config works too — detected and reported.
//   • Nothing set → the sandbox's /etc/.z-ai-config system default applies.
//   • ZAI_MODEL picks the chat model (default glm-4-plus) for every
//     createZaiModel() call that does not pin an explicit model.
//
// NEVER log, echo or persist the apiKey beyond the config file itself.
// ---------------------------------------------------------------------------

import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export type ZaiConfigSource = 'env' | 'project' | 'home' | 'system' | 'none';

export interface ZaiEnvShape {
  ZAI_API_KEY?: string;
  ZAI_BASE_URL?: string;
  ZAI_CHAT_ID?: string;
  ZAI_USER_ID?: string;
  ZAI_MODEL?: string;
}

export interface ZaiConfigStatus {
  source: ZaiConfigSource;
  /** configured through ZAI_* env vars (true → .z-ai-config is generated) */
  envConfigured: boolean;
  /** the model every unpinned createZaiModel() call will use */
  model: string;
  /** baseUrl is reported WITHOUT the key (it is not a secret, the key is) */
  baseUrl?: string;
  chatId?: string;
  userId?: string;
}

export const ZAI_DEFAULT_MODEL = 'glm-4-plus';
const ZAI_CONFIG_FILENAME = '.z-ai-config';

/** The chat model to use when the caller does not pin one. Env-pinnable. */
export function defaultZaiModel(env: ZaiEnvShape = process.env as unknown as ZaiEnvShape): string {
  const m = env.ZAI_MODEL?.trim();
  return m && m.length <= 64 ? m : ZAI_DEFAULT_MODEL;
}

/** The config JSON the SDK expects — only the four documented fields, trimmed. */
export function buildZaiConfigJson(env: ZaiEnvShape): string | null {
  const apiKey = env.ZAI_API_KEY?.trim();
  if (!apiKey) return null; // nothing to materialize
  const cfg: Record<string, string> = { apiKey };
  const baseUrl = env.ZAI_BASE_URL?.trim();
  const chatId = env.ZAI_CHAT_ID?.trim();
  const userId = env.ZAI_USER_ID?.trim();
  if (baseUrl) cfg.baseUrl = baseUrl;
  if (chatId) cfg.chatId = chatId;
  if (userId) cfg.userId = userId;
  return JSON.stringify(cfg, null, 2);
}

/**
 * Pure resolution of WHERE the active Z.ai configuration comes from.
 * `exists` describes which candidate files are present; env always wins.
 */
export function pickZaiConfigSource(
  env: ZaiEnvShape,
  exists: { project: boolean; home: boolean; system: boolean },
): ZaiConfigSource {
  if (env.ZAI_API_KEY?.trim()) return 'env';
  if (exists.project) return 'project';
  if (exists.home) return 'home';
  if (exists.system) return 'system';
  return 'none';
}

let lastStatus: ZaiConfigStatus | null = null;

/**
 * Ensure ./.z-ai-config reflects the environment before the SDK boots:
 * when ZAI_API_KEY is set we (re)write the project file — atomically, mode
 * 600 — so the deployment's Z.ai account is what answers. Idempotent and
 * cached; failures degrade to whatever file the SDK can already find.
 */
export async function ensureZaiConfig(env: ZaiEnvShape = process.env as unknown as ZaiEnvShape): Promise<ZaiConfigStatus> {
  if (lastStatus && !env.ZAI_API_KEY?.trim()) return lastStatus; // nothing to (re)materialize

  const cwd = process.cwd();
  const projectPath = path.join(cwd, ZAI_CONFIG_FILENAME);
  const homePath = path.join(os.homedir(), ZAI_CONFIG_FILENAME);
  const systemPath = path.join('/etc', ZAI_CONFIG_FILENAME);

  const [projOk, homeOk, sysOk] = await Promise.all(
    [projectPath, homePath, systemPath].map((p) =>
      fs.access(p).then(
        () => true,
        () => false,
      ),
    ),
  );

  const json = buildZaiConfigJson(env);
  let source = pickZaiConfigSource(env, { project: projOk, home: homeOk, system: sysOk });

  if (json) {
    // env wins over any existing file: write atomically (tmp + rename).
    try {
      const tmp = `${projectPath}.tmp-${process.pid}`;
      await fs.writeFile(tmp, json + '\n', { mode: 0o600 });
      await fs.rename(tmp, projectPath);
      source = 'env';
    } catch (e) {
      // read-only cwd (some hardened deployments) — the SDK may still find
      // a home/system file; report which one is left in charge.
      console.warn(
        `[zai-config] could not write ./.z-ai-config (${e instanceof Error ? e.message : String(e)}) — falling back to ${source}`,
      );
    }
  }

  lastStatus = {
    source,
    envConfigured: !!json,
    model: defaultZaiModel(env),
    baseUrl: env.ZAI_BASE_URL?.trim() || undefined,
    chatId: env.ZAI_CHAT_ID?.trim() || undefined,
    userId: env.ZAI_USER_ID?.trim() || undefined,
  };
  return lastStatus;
}

/** Status without side effects (for /api/ai/providers display). */
export async function zaiConfigStatus(env: ZaiEnvShape = process.env as unknown as ZaiEnvShape): Promise<ZaiConfigStatus> {
  if (lastStatus) return lastStatus;
  return ensureZaiConfig(env);
}

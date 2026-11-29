import { describe, it, expect } from 'vitest';
import { buildZaiConfigJson, defaultZaiModel, pickZaiConfigSource, ZAI_DEFAULT_MODEL } from './zai-config';

// ─────────────────────────────────────────────────────────────────────────────
// zai-config — the first-class Z.ai configuration layer. Pure resolution
// logic: env vars (ZAI_API_KEY/ZAI_BASE_URL/…) materialize ./.z-ai-config for
// the SDK (its ONLY supported config channel), env wins over any existing
// file, and the source ladder degrades env → project → home → system → none.
// ─────────────────────────────────────────────────────────────────────────────

describe('defaultZaiModel', () => {
  it('defaults to glm-4-plus', () => {
    expect(defaultZaiModel({})).toBe(ZAI_DEFAULT_MODEL);
    expect(defaultZaiModel({ ZAI_MODEL: '   ' })).toBe(ZAI_DEFAULT_MODEL);
  });

  it('picks up ZAI_MODEL from the environment', () => {
    expect(defaultZaiModel({ ZAI_MODEL: 'glm-4.6' })).toBe('glm-4.6');
  });

  it('rejects absurdly long model ids (falls back to the default)', () => {
    expect(defaultZaiModel({ ZAI_MODEL: 'x'.repeat(80) })).toBe(ZAI_DEFAULT_MODEL);
  });
});

describe('buildZaiConfigJson', () => {
  it('returns null without ZAI_API_KEY (nothing to materialize)', () => {
    expect(buildZaiConfigJson({})).toBeNull();
    expect(buildZaiConfigJson({ ZAI_BASE_URL: 'https://api.example.com/v1' })).toBeNull();
  });

  it('builds the SDK config shape with the documented four fields', () => {
    const json = buildZaiConfigJson({ ZAI_API_KEY: 'sk-test', ZAI_BASE_URL: 'https://api.example.com/v1' });
    expect(json).toBeTruthy();
    const cfg = JSON.parse(json as string);
    expect(cfg).toEqual({ apiKey: 'sk-test', baseUrl: 'https://api.example.com/v1' });
  });

  it('carries chat/user ids when present and drops blanks', () => {
    const cfg = JSON.parse(
      buildZaiConfigJson({ ZAI_API_KEY: ' k ', ZAI_CHAT_ID: 'c1', ZAI_USER_ID: '', ZAI_BASE_URL: ' ' }) as string,
    );
    expect(cfg).toEqual({ apiKey: 'k', chatId: 'c1' });
  });
});

describe('pickZaiConfigSource', () => {
  const none = { project: false, home: false, system: false };

  it('env always wins when ZAI_API_KEY is set', () => {
    expect(pickZaiConfigSource({ ZAI_API_KEY: 'k' }, { project: true, home: true, system: true })).toBe('env');
  });

  it('falls down the SDK search ladder: project → home → system → none', () => {
    expect(pickZaiConfigSource({}, { ...none, project: true })).toBe('project');
    expect(pickZaiConfigSource({}, { ...none, home: true })).toBe('home');
    expect(pickZaiConfigSource({}, { ...none, system: true })).toBe('system');
    expect(pickZaiConfigSource({}, none)).toBe('none');
  });

  it('empty/whitespace key does not count as env-configured', () => {
    expect(pickZaiConfigSource({ ZAI_API_KEY: '   ' }, { ...none, system: true })).toBe('system');
  });
});

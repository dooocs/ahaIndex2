import type { SnapshotRow } from './people-snapshots.ts';

// Classify creators from their published profile, independently of what they
// happen to post in any one 24-hour window. A creator can have several types.
export const FEED_AUTHOR_TYPES = [
  { id: 'ai', label: 'AI 博主', matches: /\b(?:AI|OpenAI|xAI|LLMs?|ChatGPT|Grok|Claude|Gemini|DeepMind|Anthropic|Perplexity|Hugging Face|AlphaGo)\b|人工智能|机器学习|深度学习|大模型|神经网络|提示词?工程/i },
  { id: 'opc', label: 'OPC / 独立开发', matches: /\b(?:OPC|solopreneur|indie hacker)\b|一人公司|独立开发|独立创业|个人开发者/i },
  { id: 'fitness', label: '健身博主', matches: /\b(?:fitness|bodybuilding|powerlifting|personal trainer)\b|健身|健美|力量训练|体能教练|跑步教练|运动训练/i },
] as const;

export function feedAuthorProfiles(snapshots: SnapshotRow[]) {
  const profiles = new Map<string, { tag: string; types: string[] }>();
  for (const { payload } of snapshots) {
    const person = payload?.person;
    if (typeof person?.x_handle !== 'string' || !person.x_handle.trim()) continue;
    const fields = Array.isArray(person.fields) ? person.fields.filter((f) => typeof f === 'string') : [];
    const role = String(person.role ?? '').trim();
    const nickname = String(person.nickname ?? '').trim();
    const group = String(person.person_group ?? '').trim();
    const tag = nickname || role.split(/\s*[·｜|，]\s*/u)[0] || fields[0] || group;
    const bio = [group, ...fields, role, nickname].join(' ');
    const types = FEED_AUTHOR_TYPES.filter((type) => type.matches.test(bio)).map((type) => type.id);
    profiles.set(person.x_handle.trim().replace(/^@/, '').toLowerCase(), { tag, types });
  }
  return profiles;
}

export interface FeedProfile {
  tag: string;
  types: string[];
  visible?: boolean;
  displayName?: string;
  followers?: number | null;
}

export interface CreatorSetting {
  creator_key: string;
  platform: string;
  account: string;
  name: string;
  tag: string;
  category: string;
  visible: boolean;
  followers_count?: number | null;
}

export function applyCreatorSettings(profiles: Map<string, FeedProfile>, creators: CreatorSetting[]) {
  for (const row of creators) {
    const isX = row.platform === 'x';
    const handle = isX ? row.account.toLowerCase() : 'fitness-' + row.creator_key;
    const previous = profiles.get(handle);
    const types = row.category === 'auto' ? previous?.types ?? (isX ? [] : ['fitness'])
      : row.category === 'other' ? [] : [row.category];
    const followers = typeof row.followers_count === 'number' && Number.isFinite(row.followers_count) && row.followers_count >= 0
      ? Math.round(row.followers_count)
      : previous?.followers ?? null;
    profiles.set(handle, {
      tag: row.tag || previous?.tag || '', types, visible: row.visible,
      displayName: isX && row.name.toLowerCase() === handle ? undefined : row.name,
      followers,
    });
  }
  return profiles;
}

import type { EditorialBlogInput } from '../types.ts';
import { c01CodexMaxxing } from './c01-codex-maxxing-long-running-agent-workflows.ts';
import { c02Opensky } from './c02-opensky-cross-platform-desktop-voice-agent.ts';
import { c03PopAgent } from './c03-popagent-local-ui-for-claude-code-and-codex.ts';
import { c04Flyx } from './c04-flyx-zero-dependency-local-llm-engine.ts';
import { c05UniversalEpicIncome } from './c05-universal-epic-income-future-civilization.ts';
import { c06MetaMuseFreeTokens } from './c06-meta-muse-free-tokens-and-api-guide.ts';
import { c07AiJailbreakRedTeaming } from './c07-ai-jailbreak-prompts-red-teaming-and-defense.ts';

export const WAVE2_EDITORIAL_POSTS: readonly EditorialBlogInput[] = [
  c01CodexMaxxing,
  c02Opensky,
  c03PopAgent,
  c04Flyx,
  c05UniversalEpicIncome,
  c06MetaMuseFreeTokens,
  c07AiJailbreakRedTeaming,
];

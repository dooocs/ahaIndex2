import type { DossierCategory } from '../people-curation.ts';

export type DossierStage = '0→1 已跑通' | '中阶标杆' | '进行中';
export type WorkStatus = '主力在跑' | '已退出' | '已开源交接' | '已关停' | '持续迭代' | '成果凭证';

export interface DossierWork {
  name: string;
  tagline: string;
  status: WorkStatus;
  metric: string;
  url?: string;
  note?: string;
}

export interface LedgerItem {
  label: string;
  value: string;
  detail?: string;
  tone?: 'accent' | 'neutral';
}

export interface DossierStep {
  phase: string;
  title: string;
  body: string;
}

export interface PersonDossier {
  slug: string;
  name: string;
  alias?: string;
  role: string;
  category: DossierCategory;
  stage: DossierStage;
  originTags: string[];
  headline: string;
  cardWorks: string;
  cardSummary: string;
  cardFacts: readonly [readonly [string, string], readonly [string, string], readonly [string, string]];
  avatarUrl?: string;
  profiles: { label: string; url: string }[];
  works: DossierWork[];
  ledger: {
    title: string;
    asOf: string;
    items: LedgerItem[];
    caveat: string;
  };
  verdict: {
    summary: string;
    /** Internal editorial audit trail (not rendered publicly). */
    correction?: string;
  };
  steps: DossierStep[];
  pitfalls: { title: string; body: string }[];
  toolkit: { label: string; value: string }[];
  tryThis: string;
  sources: { title: string; url: string; platform: string; date?: string }[];
  verifiedAt: string;
}

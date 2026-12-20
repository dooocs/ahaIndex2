// 人物首页：蜗牛挑的最多 100 个人，按排位展示。
//
// 排位是阿里云 persons.featured_rank（1–100，不重复；set_featured_people()
// 一次性重排），随发布快照同步过来。没有排位的人（多数是动态里的 X 博主）
// 不上首页，但个人页照旧。
import { isPracticeGroup, practiceText, type Person, type PracticeGroup } from './people.ts';
import type { LifeGrid } from './life-grid.ts';
import type { SnapshotRow } from './people-snapshots.ts';
import { directoryEditorial, LIGHTHOUSE_ORDER, type ReasonSource } from './people-editorial.ts';
import { leiJunPortraitCredit, type PortraitCredit } from './people-portrait-credits.ts';
import { practiceHighlight, type PracticeHighlight } from './people-highlights.ts';
import { accountAvatar } from './people-account-avatars.ts';

export const FEATURED_LIMIT = 100;

export interface LighthouseCard {
  slug: string;
  name: string;
  altName: string | null;
  role: string;
  group: string;
  cover: string;
  reason: string;
  reasonSource?: ReasonSource;
  credit: PortraitCredit | null;
  facts: { value: string; label: string }[];
  arcsCount: number;
  eventsCount: number;
}

export interface FeaturedCard {
  slug: string;
  rank: number;
  /** 人物显示名，有中文名时优先使用。 */
  name: string;
  avatar: string | null;
}

interface DirectoryCard extends FeaturedCard {
  cover: string;
  reason: string;
  category?: PracticeGroup;
  role?: string;
  highlight?: PracticeHighlight;
  reasonSource?: ReasonSource;
  credit: PortraitCredit | null;
}

/** 有排位、并且确实有页面的人 → 首页卡片，按排位排好，最多 100 张。 */
export function featuredCards(
  snapshots: Pick<SnapshotRow, 'slug' | 'payload'>[],
  hasPage: (slug: string) => boolean,
): FeaturedCard[] {
  return snapshots
    .map((s) => ({ s, p: (s.payload?.person ?? {}) as Record<string, any> }))
    .filter(({ s, p }) => Number.isInteger(p.featured_rank) && p.featured_rank >= 1 && hasPage(p.slug ?? s.slug))
    .sort((a, b) => a.p.featured_rank - b.p.featured_rank)
    .slice(0, FEATURED_LIMIT)
    .map(({ s, p }) => ({
      slug: p.slug ?? s.slug,
      rank: p.featured_rank,
      name: p.name_zh || p.name,
      avatar: p.avatar_url ?? null,
    }));
}

export function directoryCards(featured: FeaturedCard[], people: Person[] = []): DirectoryCard[] {
  const profiles = new Map(people.map((p) => [p.slug, p]));
  return featured.flatMap<DirectoryCard>((person) => {
    const p = profiles.get(person.slug);
    if (p && isPracticeGroup(p.group)) {
      const [reason] = practiceText(p.take?.text);
      return [{
        ...person, avatar: p.avatar_url ?? null,
        // The editor needs the stored value, not the fallback shown to readers.
        cover: p.avatar_url ?? accountAvatar(p.slug)?.src ?? '', credit: null,
        category: p.group, role: p.role, reason,
        highlight: practiceHighlight(p.slug, reason, p.record),
      }];
    }
    const editorial = directoryEditorial[person.slug];
    if (!editorial) return [];
    const cover = person.avatar || editorial.portrait.src;
    const credit = cover === editorial.portrait.src ? editorial.portrait : null;
    return [{
      ...person,
      cover,
      reason: editorial.reason,
      reasonSource: editorial.reasonSource,
      credit: person.slug === 'lei-jun' ? leiJunPortraitCredit(cover) : credit,
    }];
  });
}

function firstSentence(text: string | null | undefined): string {
  const clean = (text ?? '').trim();
  if (!clean) return '';
  const match = clean.match(/^[^。！？!?]+[。！？!?]/);
  return match ? match[0] : clean;
}

/** 人生长卷（灯塔人物）目录卡片，按编辑顺序排好，其余新增长卷按事件数附后。 */
export function lighthouseCards(grids: LifeGrid[]): LighthouseCard[] {
  const orderOf = (slug: string) => {
    const idx = LIGHTHOUSE_ORDER.indexOf(slug);
    return idx === -1 ? LIGHTHOUSE_ORDER.length : idx;
  };
  return [...grids]
    .sort((a, b) => orderOf(a.slug) - orderOf(b.slug) || b.events.length - a.events.length || a.slug.localeCompare(b.slug))
    .map((g) => {
      const editorial = directoryEditorial[g.slug];
      const cover = g.avatarUrl || editorial?.portrait.src || '';
      const credit = g.slug === 'lei-jun'
        ? leiJunPortraitCredit(cover)
        : (editorial && cover === editorial.portrait.src ? editorial.portrait : null);
      const name = g.nameZh ?? g.name;
      const altName = g.nameZh && g.nameZh !== g.name ? g.name : null;
      const careerFacts = g.facts.filter((f) => f.label !== '今年' && f.label !== '享年');
      const rawFacts = careerFacts.length >= 2
        ? careerFacts.slice(0, 3)
        : [
            ...careerFacts.filter((f) => f.label !== '个事件'),
            { value: String(g.arcs.length), label: '条主线' },
            { value: String(g.events.length), label: '个事件' },
          ].slice(0, 3);
      const cardFacts = rawFacts.map((f) => {
        if (f.label === '个事件') return { label: '收录事件', value: `${f.value} 个` };
        if (f.label === '条主线') return { label: '人生主线', value: `${f.value} 条` };
        return f;
      });
      return {
        slug: g.slug,
        name,
        altName,
        role: g.role ?? '',
        group: g.group ?? '灯塔人物',
        cover,
        reason: editorial?.reason ?? firstSentence(g.take) ?? g.role ?? '',
        reasonSource: editorial?.reasonSource,
        credit,
        facts: cardFacts,
        arcsCount: g.arcs.length,
        eventsCount: g.events.length,
      };
    });
}

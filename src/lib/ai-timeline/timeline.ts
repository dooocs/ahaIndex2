// Adapted from AI Era, MIT. See public/ai-timeline/LICENSE.txt.
import snapshot from "./events.json";
import type { Addresses } from "./markdown.ts";

export const DOMAINS = [
  { id: "foundations", label: "理论基础", description: "数学、逻辑与计算理论如何为人工智能奠基。" },
  { id: "hardware", label: "硬件", description: "从机械装置到芯片，机器如何获得算力。" },
  { id: "learning", label: "机器学习", description: "让机器从数据和经验中学习的算法与架构。" },
  { id: "language", label: "语言", description: "机器如何学会阅读、写作、翻译和对话。" },
  { id: "vision", label: "视觉", description: "机器如何理解和生成图像与视频。" },
  { id: "robotics", label: "机器人", description: "机器如何感知周围的世界并采取行动。" },
  { id: "science-medicine", label: "科学与医学", description: "人工智能如何改变科学发现与医疗实践。" },
  { id: "arts-media", label: "艺术与媒体", description: "人工智能如何影响艺术、音乐、游戏和媒体。" },
  { id: "economy-work", label: "经济与工作", description: "人工智能如何改变产业、商业与职业。" },
  { id: "policy-safety", label: "政策与安全", description: "围绕人工智能的法律、制度、伦理和安全研究。" },
] as const;

export type DomainId = typeof DOMAINS[number]["id"];
export interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  summary: string;
  domains: DomainId[];
  related: string[];
  sources: { title: string; url: string; archive_url?: string }[];
  proposed_by: { kind: string; agent?: string };
  commit: string;
  pullRequest?: number;
}
export const FEED_LICENSE = "[AI Era contributors](https://github.com/Baukaalm/ai-era) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · 向上研究所中文编译";
export const REPOSITORY = "Baukaalm/ai-era";
export const REPOSITORY_URL = `https://github.com/${REPOSITORY}`;

/** The site in one sentence: the front page, llms.txt and link previews all say this. */
export const SITE_DESCRIPTION =
  "从 1700 年至今，按年代和领域浏览人工智能发展史，查阅每个事件的资料来源。";

export interface TimelineEntry {
  event: TimelineEvent;
  /** Path of the event file in the repository. */
  file: string;
}

/** A link inside the site: follows the base path, so the site survives a move under a prefix. */
export function href(path = ""): string {
  return `/ai-timeline/${path.replace(/^\//, "")}`;
}

/** Absolute addresses for what is read away from the site: Markdown, llms.txt, the sitemap. */
export function addresses(site: URL | undefined): Addresses {
  return { site: new URL(href(), site).href, repository: REPOSITORY_URL };
}

export function eventHref(id: string): string {
  return href(`events/${id}/`);
}

export function domainHref(id: DomainId): string {
  return href(`domain/${id}/`);
}

export function domainLabel(id: DomainId): string {
  return DOMAINS.find((domain) => domain.id === id)?.label ?? id;
}

const timeline: TimelineEntry[] = (snapshot as TimelineEvent[]).map((event) => ({
  event, file: `events/${event.id.slice(0, 4)}/${event.id}.yaml`,
}));

export function getTimeline(): TimelineEntry[] {
  return timeline;
}

export function editUrl(file: string): string {
  return `${REPOSITORY_URL}/edit/main/${file}`;
}

export const DISCUSSIONS_URL = `${REPOSITORY_URL}/discussions`;

/** A new discussion about one event, in the category kept for that; its form takes the address. */
export function discussUrl(event: TimelineEvent, page: string): string {
  const query = new URLSearchParams({
    category: "events",
    title: `[${event.id}] ${event.title}`,
    event: page,
  });
  return `${DISCUSSIONS_URL}/new?${query.toString()}`;
}

export function discussionsSearchUrl(id: string): string {
  return `${DISCUSSIONS_URL}?discussions_q=${encodeURIComponent(id)}`;
}

// Route new proposals to the Chinese edition. Source attribution stays with AI Era.
const proposal = new URLSearchParams({
  category: "ideas",
  title: "[AI 时间线] ",
  body: "事件日期：\n事件简介：\n资料来源（链接）：",
});
export const PROPOSE_URL = `https://github.com/dooocs/ahaIndex2/discussions/new?${proposal}`;

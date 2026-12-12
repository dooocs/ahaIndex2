// The Markdown twin of every page: what AI 智能体 reads instead of the HTML. Built from the same
// events as the pages, so the two cannot drift apart.
import { DOMAINS, FEED_LICENSE, PROPOSE_URL, type DomainId, type TimelineEvent } from "./timeline.ts";

import { decadeOf, formatDate } from "./format.ts";

/** Addresses the Markdown points at. `site` is the front page, ending in a slash. */
export interface Addresses {
  site: string;
  repository: string;
}

/** The Markdown twin of a page whose address ends in a slash. */
export function markdownUrl(pageUrl: string): string {
  return `${pageUrl}index.md`;
}

function eventUrl(site: string, id: string): string {
  return `${site}events/${id}/`;
}

function domainUrl(site: string, id: DomainId): string {
  return `${site}domain/${id}/`;
}

function labelOf(id: DomainId): string {
  return DOMAINS.find((domain) => domain.id === id)?.label ?? id;
}

/** Event text is plain text: keep it from being read as Markdown. */
export function escapeMarkdown(text: string): string {
  return text.replace(/([\\`*_[\]<>])/g, "\\$1");
}

function link(text: string, url: string): string {
  return `[${escapeMarkdown(text)}](${url})`;
}

function eventLine(event: TimelineEvent, site: string): string {
  const fields = event.domains.map(labelOf).join(", ");
  const page = markdownUrl(eventUrl(site, event.id));
  return `- ${formatDate(event.date)}: ${link(event.title, page)} (${fields})`;
}

function span(events: readonly TimelineEvent[]): string {
  const first = events[0];
  const last = events.at(-1);
  if (first === undefined || last === undefined) return "暂无事件。";
  return `共 ${events.length} 条，${first.date.slice(0, 4)} 至 ${last.date.slice(0, 4)} 年。`;
}

function byDecade(events: readonly TimelineEvent[], site: string): string[] {
  const lines: string[] = [];
  let current: number | undefined;
  for (const event of events) {
    const decade = decadeOf(event.date);
    if (decade !== current) {
      lines.push("", `## ${String(decade)} 年代`, "");
      current = decade;
    }
    lines.push(eventLine(event, site));
  }
  return lines;
}

export interface ListPage {
  title: string;
  description: string;
  /** Address of the HTML page this Markdown stands for. */
  page: string;
  /** Events of the page, oldest first. */
  events: readonly TimelineEvent[];
  /** The domain of the page; omit on the whole timeline. */
  domain?: DomainId;
}

/** 全部事件 or one domain of it: one line per event. */
export function listMarkdown(list: ListPage, { site }: Addresses): string {
  const fields = DOMAINS.filter((domain) => domain.id !== list.domain)
    .map((domain) => link(domain.label, markdownUrl(domainUrl(site, domain.id))))
    .join(", ");
  return [
    `# ${escapeMarkdown(list.title)}`,
    "",
    `> ${list.description}`,
    "",
    `${span(list.events)}点击条目可查看正文与出处。`,
    "",
    list.domain === undefined
      ? `分领域浏览 · ${fields}`
      : `${link("全部事件", markdownUrl(site))} · 其他领域 · ${fields}`,
    ...byDecade(list.events, site),
    "",
    "---",
    "",
    `- 网页版 ${list.page}`,
    `- 全部事件数据 ${site}events.json`,
    `- ${FEED_LICENSE}`,
    "",
  ].join("\n");
}

export interface EventPage {
  event: TimelineEvent;
  /** Path of the event file in the repository. */
  file: string;
  /** The events this one names as related, in the order it names them. */
  related: readonly TimelineEvent[];
  previous?: TimelineEvent | undefined;
  next?: TimelineEvent | undefined;
}

/** One event: its paragraph, sources and neighbours. */
export function eventMarkdown(
  { event, file, related, previous, next }: EventPage,
  { site, repository }: Addresses,
): string {
  const fields = event.domains
    .map((domain) => link(labelOf(domain), markdownUrl(domainUrl(site, domain))))
    .join(", ");
  const sources = event.sources.map((source, index) => {
    const archived = source.archive_url ? `，存档 ${source.archive_url}` : "";
    return `${String(index + 1)}. ${link(source.title, source.url)}${archived}`;
  });
  const neighbours = [
    previous && `- 上一条 ${eventLine(previous, site).slice(2)}`,
    next && `- 下一条 ${eventLine(next, site).slice(2)}`,
  ].filter((line) => line !== undefined);
  const proposer =
    event.proposed_by.kind === "agent"
      ? `AI 智能体${event.proposed_by.agent ? ` (${event.proposed_by.agent})` : ""}`
      : "个人贡献者";
  return [
    `# ${escapeMarkdown(event.title)}`,
    "",
    `- 日期 ${formatDate(event.date)}`,
    `- 领域 ${fields}`,
    "",
    escapeMarkdown(event.summary),
    "",
    "## 参考资料",
    "",
    ...sources,
    ...(related.length > 0
      ? ["", "## 相关事件", "", ...related.map((other) => eventLine(other, site))]
      : []),
    ...(neighbours.length > 0 ? ["", "## 相邻事件", "", ...neighbours] : []),
    "",
    "---",
    "",
    `- 由 ${proposer} 提议，原站人工审核后发布。`,
    `- 网页版 ${eventUrl(site, event.id)}`,
    `- 纠错与补充 ${repository}/edit/main/${file}`,
    `- ${link("全部事件", markdownUrl(site))}`,
    `- ${FEED_LICENSE}`,
    "",
  ].join("\n");
}

/** /llms.txt: where an agent should start, in the llmstxt.org form. */
export function llmsText(
  events: readonly TimelineEvent[],
  description: string,
  { site, repository }: Addresses,
): string {
  const counts = new Map<DomainId, number>();
  for (const event of events) {
    for (const domain of event.domains) counts.set(domain, (counts.get(domain) ?? 0) + 1);
  }
  return [
    "# AI 时间线",
    "",
    `> ${description}`,
    "",
    `${span(events)}每条事件包含日期、标题、正文、领域与参考资料。${FEED_LICENSE}`,
    "",
    "## 时间线",
    "",
    `- ${link("全部事件", markdownUrl(site))}（按时间排序，每个页面都提供 index.md）`,
    `- ${link("events.json", `${site}events.json`)}（含正文和参考资料）`,
    "",
    "## 领域",
    "",
    ...DOMAINS.map(
      (domain) =>
        `- ${link(domain.label, markdownUrl(domainUrl(site, domain.id)))} · ${domain.description}共 ${counts.get(domain.id) ?? 0} 条`,
    ),
    "",
    "## 参与 AI 时间线",
    "",
    `- ${link("提议新事件", PROPOSE_URL)}`,
    "",
    "## 原项目资料",
    `- ${link("ai-era-mcp", `${repository}/tree/main/packages/mcp`)}（检索英文原站）`,
    `- ${link("代码仓库", repository)}`,
    "",
  ].join("\n");
}

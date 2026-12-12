import type { APIRoute } from "astro";

import { listMarkdown } from "../../lib/ai-timeline/markdown.ts";
import { SITE_DESCRIPTION, addresses, getTimeline } from "../../lib/ai-timeline/timeline.ts";

// The front page for agents: every event in one line.
export const GET: APIRoute = async ({ site }) => {
  const timeline = getTimeline();
  const to = addresses(site);
  const body = listMarkdown(
    {
      title: "AI 时间线",
      description: SITE_DESCRIPTION,
      page: to.site,
      events: timeline.map(({ event }) => event),
    },
    to,
  );
  return new Response(body, {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
};

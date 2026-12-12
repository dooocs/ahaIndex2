import type { APIRoute } from "astro";

import { eventMarkdown } from "../../../../lib/ai-timeline/markdown.ts";
import { addresses, getTimeline } from "../../../../lib/ai-timeline/timeline.ts";

export function getStaticPaths() {
  const timeline = getTimeline();
  return timeline.map(({ event }) => ({ params: { id: event.id } }));
}

export const GET: APIRoute = async ({ site, params }) => {
  const timeline = getTimeline();
  const index = timeline.findIndex(({ event }) => event.id === params.id);
  const entry = timeline[index];
  if (entry === undefined) return new Response(null, { status: 404 });
  const related = entry.event.related.flatMap(
    (id) => timeline.find((other) => other.event.id === id)?.event ?? [],
  );
  const body = eventMarkdown(
    {
      event: entry.event,
      file: entry.file,
      related,
      previous: timeline[index - 1]?.event,
      next: timeline[index + 1]?.event,
    },
    addresses(site),
  );
  return new Response(body, {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
};

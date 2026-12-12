import type { APIRoute } from "astro";
import { addresses, getTimeline } from "../../lib/ai-timeline/timeline.ts";

export const GET: APIRoute = ({ site }) => {
  const front = addresses(site).site;
  const events = getTimeline().map(({ event }) => ({
    ...event, url: `${front}events/${event.id}/`,
  }));
  return Response.json({
    schema_version: 1,
    // Timestamp of the source revision, so identical builds produce identical files.
    generated_at: "2026-12-12T09:14:53Z",
    license: "CC BY 4.0",
    attribution: "AI Era contributors · https://github.com/Baukaalm/ai-era · 向上研究所中文编译",
    license_url: "https://creativecommons.org/licenses/by/4.0/",
    count: events.length,
    events,
  });
};

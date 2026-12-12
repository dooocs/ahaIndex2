import { DOMAINS } from "../lib/ai-timeline/timeline.ts";
import type { APIRoute } from "astro";

import { addresses, getTimeline } from "../lib/ai-timeline/timeline.ts";

export const GET: APIRoute = async ({ site }) => {
  const timeline = getTimeline();
  const front = addresses(site).site;
  const pages = [
    front,
    ...DOMAINS.map((domain) => `${front}domain/${domain.id}/`),
    ...timeline.map(({ event }) => `${front}events/${event.id}/`),
  ];
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map((page) => `<url><loc>${page}</loc></url>`),
    "</urlset>",
    "",
  ].join("\n");
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8" } });
};

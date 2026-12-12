import { entries } from '../lib/startups/data';
import { pathOf } from '../lib/startups/model';
import { absoluteUrl, renderUrlset } from '../lib/sitemap';

export function GET() {
  return new Response(renderUrlset(['/startups', ...entries.map(pathOf)].map(path => ({ url: absoluteUrl(path) }))),
    { headers: { 'content-type': 'application/xml; charset=utf-8' } });
}

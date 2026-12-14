import { entries } from '../lib/startups/data';
import { founders, founderInfo } from '../lib/startups/founders';
import { pathOf, founderPath } from '../lib/startups/model';
import { absoluteUrl, renderUrlset } from '../lib/sitemap';

export function GET() {
  const profiles = [...founders.keys()].filter(name => founderInfo(name).bio || founders.get(name)!.length > 1);
  return new Response(renderUrlset(['/startups', ...entries.map(pathOf), ...profiles.map(founderPath)].map(path => ({ url: absoluteUrl(path) }))),
    { headers: { 'content-type': 'application/xml; charset=utf-8' } });
}

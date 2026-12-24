import { buildOpenApiDocument } from '../lib/ai-index';

export function GET() {
  return new Response(JSON.stringify(buildOpenApiDocument(), null, 2) + '\n', {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

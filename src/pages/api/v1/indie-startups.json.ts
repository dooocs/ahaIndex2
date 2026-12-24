import { buildVerifiedStartupsApiPayload } from '../../../lib/ai-index';
import { entries, today } from '../../../lib/startups/data';

export function GET() {
  const payload = buildVerifiedStartupsApiPayload({
    entries,
    generatedDate: today,
  });

  return new Response(JSON.stringify(payload, null, 2) + '\n', {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

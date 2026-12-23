import dealsSnapshot from '../../../data/deals.json';
import freeResourcesSnapshot from '../../../data/free-resources.json';
import { buildVerifiedDealsApiPayload } from '../../../lib/ai-index';
import type { DealCatalog } from '../../../lib/deals';

export async function GET() {
  const payload = buildVerifiedDealsApiPayload({
    freeCatalog: freeResourcesSnapshot,
    dealCatalog: dealsSnapshot as DealCatalog,
  });

  return new Response(JSON.stringify(payload, null, 2) + '\n', {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

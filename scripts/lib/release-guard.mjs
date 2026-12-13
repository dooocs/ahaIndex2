import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function releaseGuard(client, batch = '') {
  const blocked = new Set();
  let schema = false,
    deploying = '';
  for (let offset = 0; ;) {
    const { data, error } = await client
      .from('daily_release_guard')
      .select('kind,value')
      .order('kind')
      .order('value')
      .range(offset, offset + 499);
    if (error || !data) throw new Error('Publication guard unavailable');
    if (!data.length) break;
    offset += data.length;
    for (const { kind, value } of data) {
      if (kind === 'schema' && value === '1') schema = true;
      else if (kind === 'deploying') deploying = value;
      else if (
        (kind === 'article' && /^[a-zA-Z0-9_-]+$/.test(value)) ||
        (kind === 'daily' && /^\d{4}-\d\d-\d\d$/.test(value))
      )
        blocked.add(kind + '/' + value);
      else throw new Error('Invalid publication guard');
    }
  }
  if (!schema || deploying !== batch) throw new Error('Missing guard or conflicting release');
  return blocked;
}

export async function verifyVisibility(blocked, ...roots) {
  if (!blocked.size) return;
  for (const root of roots) {
    for (const file of await readdir(root, { recursive: true })) {
      if (!/\.(html|json|xml)$/.test(file)) continue;
      if (blocked.has(file.replace(/\/index\.html$/, ''))) throw new Error('Retired page in build: ' + file);
      const body = await readFile(join(root, file), 'utf8');
      for (const [, key] of body.matchAll(/\/(article\/[\w-]+|daily\/\d{4}-\d\d-\d\d)(?![\w-])/g)) {
        if (blocked.has(key)) throw new Error('Retired reference in ' + file + ': ' + key);
      }
      if (file.endsWith('.json')) {
        for (const [, id] of body.matchAll(
          /"(?:processed_item_id|pid|date|snapshot_date)"\s*:\s*"([\w-]+)"/g,
        )) {
          if (blocked.has('article/' + id) || blocked.has('daily/' + id))
            throw new Error('Retired record in ' + file);
        }
      }
    }
  }
}

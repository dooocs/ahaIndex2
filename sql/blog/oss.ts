// Alibaba Cloud OSS V4. Keep the bucket private and sign reads only for the
// media IDs present in the version the caller is allowed to read.
type Env = (name: string) => string | undefined;
const algorithm = 'OSS4-HMAC-SHA256';
const version = 'aliyun_v4_request';
const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
const uri = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase());
const queryString = (fields: Record<string, string>) =>
  Object.keys(fields).sort().map(key => uri(key) + '=' + uri(fields[key])).join('&');

async function hmac(key: BufferSource, value: string) {
  const imported = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', imported, encoder.encode(value));
}

export async function blogOss(env: Env, now = new Date()) {
  const bucket = env('BLOG_OSS_BUCKET')?.trim();
  const region = env('BLOG_OSS_REGION')?.trim() || 'cn-hangzhou';
  const id = env('BLOG_OSS_ACCESS_KEY_ID')?.trim();
  const secret = env('BLOG_OSS_ACCESS_KEY_SECRET')?.trim();
  if (!bucket || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) ||
    !/^cn-[a-z0-9-]+$/.test(region) || !id || !secret) throw new Error('media_unavailable');
  const host = bucket + '.oss-' + region + '.aliyuncs.com';
  const endpoint = 'https://' + host;
  const date = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const scope = date.slice(0, 8) + '/' + region + '/oss/' + version;
  const credential = id + '/' + scope;
  let key: BufferSource = encoder.encode('aliyun_v4' + secret);
  for (const piece of scope.split('/')) key = await hmac(key, piece);

  function path(post: string, media: string) {
    return 'blog/' + post + '/' + media;
  }

  async function url(method: 'GET' | 'HEAD', post: string, media: string, seconds: number) {
    const resource = path(post, media).split('/').map(uri).join('/');
    const query = queryString({
      'x-oss-additional-headers': 'host',
      'x-oss-credential': credential,
      'x-oss-date': date,
      'x-oss-expires': String(seconds),
      'x-oss-signature-version': algorithm,
    });
    const canonical = [method, '/' + bucket + '/' + resource, query,
      'host:' + host + '\n', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
    const digest = hex(await crypto.subtle.digest('SHA-256', encoder.encode(canonical)));
    const signature = hex(await hmac(key, [algorithm, date, scope, digest].join('\n')));
    return endpoint + '/' + resource + '?' + query + '&x-oss-signature=' + signature;
  }

  async function upload(post: string, media: string, type: string, size: number) {
    const fields: Record<string, string> = {
      key: path(post, media),
      'x-oss-content-type': type,
      'x-oss-object-acl': 'private',
      'x-oss-signature-version': algorithm,
      'x-oss-credential': credential,
      'x-oss-date': date,
      'x-oss-forbid-overwrite': 'true',
      success_action_status: '204',
    };
    const policy = btoa(JSON.stringify({
      expiration: new Date(now.getTime() + 10 * 60000).toISOString(),
      conditions: [{ bucket }, ...Object.entries(fields).map(([name, value]) => ['eq', '$' + name, value]),
        ['content-length-range', size, size]],
    }));
    return { url: endpoint, fields: { ...fields, policy, 'x-oss-signature': hex(await hmac(key, policy)) } };
  }

  return { url, upload };
}

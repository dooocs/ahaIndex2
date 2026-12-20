import { BLOG_MEDIA_BUCKET, blogMediaSize, blogMediaType } from '../../src/lib/blog-content.ts';

const objectKey = (post: string, media: string) => `${post}/${media}`;

export function blogStorage(url: string, publicUrl: string, key: string, fetcher = fetch) {
  const storage = new URL('/storage/v1/', url);
  const browser = new URL(publicUrl);

  async function request(path: string, data?: unknown) {
    return fetcher(new URL(path, storage), {
      method: data === undefined ? 'GET' : 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { apikey: key, Authorization: 'Bearer ' + key,
        ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  }

  function toBrowserUrl(value: unknown, expected: string) {
    if (typeof value !== 'string') throw new Error('media_unavailable');
    const signed = new URL(value, storage);
    const expectedPath = '/' + expected;
    if (![expectedPath, '/storage/v1' + expectedPath].includes(signed.pathname)
      || !signed.searchParams.get('token')) throw new Error('media_unavailable');
    return new URL('/storage/v1' + expectedPath + signed.search, browser).href;
  }

  async function upload(post: string, media: string) {
    const path = `object/upload/sign/${BLOG_MEDIA_BUCKET}/${objectKey(post, media)}`;
    const response = await request(path, {});
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      if (response.status === 409 || String(error?.statusCode) === '409') {
        return { exists: true };
      }
      throw new Error('media_unavailable');
    }
    return { url: toBrowserUrl((await response.json()).url, path) };
  }

  async function present(post: string, media: string) {
    const type = blogMediaType(media);
    if (!type) return false;
    const response = await request(`object/info/${BLOG_MEDIA_BUCKET}/${objectKey(post, media)}`);
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 404 || String(data?.statusCode) === '404') return false;
      throw new Error('media_unavailable');
    }
    const size = Number(data?.size ?? data?.metadata?.size);
    const contentType = data?.contentType ?? data?.content_type ?? data?.mimetype ?? data?.metadata?.mimetype;
    return size > 0 && size <= blogMediaSize(type) && contentType === type;
  }

  async function reads(post: string, ids: string[], expiresIn: number) {
    const paths = ids.map(media => objectKey(post, media));
    const response = await request(`object/sign/${BLOG_MEDIA_BUCKET}`, { paths, expiresIn });
    const values = await response.json();
    if (!response.ok || !Array.isArray(values)) throw new Error('media_unavailable');
    const results = new Map(values.map(result => [result.path, result]));
    return ids.map((id, i) => {
      const result = results.get(paths[i]);
      if (result?.error) throw new Error('media_unavailable');
      return {
        id,
        kind: blogMediaType(id)?.startsWith('video/') ? 'video' : 'image',
        url: toBrowserUrl(result?.signedURL, `object/sign/${BLOG_MEDIA_BUCKET}/${paths[i]}`),
      };
    });
  }

  async function signPaths(paths: string[], expiresIn: number) {
    const signed = new Map<string, string>();
    if (!paths.length) return signed;
    const response = await request(`object/sign/${BLOG_MEDIA_BUCKET}`, { paths, expiresIn });
    const values = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(values)) return signed;
    const results = new Map(values.map(result => [result.path, result]));
    for (const path of paths) {
      const result = results.get(path);
      if (!result || result.error || typeof result.signedURL !== 'string') continue;
      try {
        signed.set(path, toBrowserUrl(result.signedURL, `object/sign/${BLOG_MEDIA_BUCKET}/${path}`));
      } catch {
        // Ignore an invalid cover URL so the remaining blog list still renders.
      }
    }
    return signed;
  }

  return { upload, present, reads, signPaths };
}

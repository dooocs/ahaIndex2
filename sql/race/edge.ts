type Env = (name: string) => string | undefined;

const ALLOWED_ORIGINS = new Set(['https://www.amazingindex.com', 'https://amazingindex.com']);
const ALLOWED_TURNSTILE_HOSTS = new Set(['www.amazingindex.com', 'amazingindex.com']);
const MAX_BODY_BYTES = 4096;
const CONTROL_OR_INVISIBLE = /[\u0000-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF]/;
const HAS_VISIBLE_TOKEN = /[\p{L}\p{N}]/u;
const URL_OR_DOMAIN = /(?:https?:\/\/|www\.|(?:^|[^a-z0-9-])(?:t\.me|wa\.me)\/|[a-z0-9-]+\.(?:com|cn|net|org|vip|top|xyz|cc|me|io|gg|tv|app|site|shop|icu|link|club|live|fun|bet|win|pro|work|info|biz|co)(?:$|[^a-z0-9]))/i;
const COMPACT_SPAM_TERMS = [
  '微信', '加微', '加v', '企鹅', '扣扣', 'qq群', '电报', 'telegram', '公众号', '扫码',
  '代练', '代打', '外挂', '脚本', '刷榜', '博彩', '棋牌', '菠菜', '色情', '约炮',
  '办证', '发票', '贷款', '兼职', '日结', '网赚', '返利', '优惠券', '招代理', '卖片',
  '裸聊', '赌博', '彩票', '六合彩', '私服', '开户', '梯子', '翻墙',
  '操你', '草泥马', '妈逼', '傻逼', '傻b', '煞笔', '滚蛋', '去死',
];
const BOUNDED_BAD_ASCII = /(?:^|[^a-z])(?:vx|wx|sb|cnm|nmsl|vpn|fuck|shit|bitch|cunt|nigger|faggot)(?:$|[^a-z])/i;
const CONTACT_HANDLE_ASCII = /(?:^|[^a-z])(?:vx|wx|qq)[\s._:\-]*[a-z0-9]{4,}/i;

function toHalfwidthLower(text: string): string {
  return text.replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).toLowerCase();
}

export function validateRaceNickname(raw: unknown): { ok: true; value: string } | { ok: false; error: 'invalid_nickname' } {
  if (typeof raw !== 'string') return { ok: false, error: 'invalid_nickname' };
  if (CONTROL_OR_INVISIBLE.test(raw)) return { ok: false, error: 'invalid_nickname' };
  const trimmed = raw.trim();
  const len = [...trimmed].length;
  if (len < 1 || len > 12 || !HAS_VISIBLE_TOKEN.test(trimmed)) return { ok: false, error: 'invalid_nickname' };

  const half = toHalfwidthLower(trimmed);
  if (URL_OR_DOMAIN.test(half) || BOUNDED_BAD_ASCII.test(half) || CONTACT_HANDLE_ASCII.test(half)) {
    return { ok: false, error: 'invalid_nickname' };
  }
  const compact = half.replace(/[\s._\-+*·•|/\\~`'".,!?()[\]{}<>]+/g, '');
  if (/\d{7,}/.test(compact)) return { ok: false, error: 'invalid_nickname' };
  if (COMPACT_SPAM_TERMS.some(term => compact.includes(term))) return { ok: false, error: 'invalid_nickname' };

  return { ok: true, value: trimmed };
}

export function extractClientIp(request: Request): string | null {
  const candidates = [
    request.headers.get('cf-connecting-ip'),
    request.headers.get('ali-cdn-real-ip'),
    request.headers.get('x-real-ip'),
    request.headers.get('x-forwarded-for')?.split(',')[0],
  ];
  for (const candidate of candidates) {
    const ip = candidate?.trim().toLowerCase() || '';
    if (ip && ip.length <= 64 && /^[0-9a-f:.]+$/.test(ip)) return ip;
  }
  return null;
}

const hex = (bytes: Uint8Array) => [...bytes].map(n => n.toString(16).padStart(2, '0')).join('');

async function hashIp(ip: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`race-ip:${salt}:${ip}`);
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new Error('invalid_request');
  }
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
    throw new Error('request_too_large');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new Error('invalid_request');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new Error('request_too_large');
    }
    text += decoder.decode(value, { stream: true });
  }
  const parsed = JSON.parse(text + decoder.decode());
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid_request');
  return parsed as Record<string, unknown>;
}

async function verifyTurnstile(
  token: string,
  secret: string,
  ip: string | null,
  fetcher: typeof fetch,
): Promise<{ ok: true } | { ok: false; error: 'captcha_failed' | 'captcha_unavailable'; status: number }> {
  const params = new URLSearchParams({ secret, response: token });
  if (ip) params.set('remoteip', ip);
  let res: Response;
  try {
    res = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return { ok: false, error: 'captcha_unavailable', status: 503 };
  }
  if (!res.ok) return { ok: false, error: 'captcha_unavailable', status: 503 };
  let data: { success?: boolean; hostname?: string } | null = null;
  try {
    data = await res.json();
  } catch {
    return { ok: false, error: 'captcha_unavailable', status: 503 };
  }
  if (data?.success !== true) return { ok: false, error: 'captcha_failed', status: 403 };
  if (typeof data.hostname === 'string' && data.hostname && !ALLOWED_TURNSTILE_HOSTS.has(data.hostname.toLowerCase())) {
    return { ok: false, error: 'captcha_failed', status: 403 };
  }
  return { ok: true };
}

export async function handleRaceScore(request: Request, env: Env, fetcher = fetch): Promise<Response> {
  const origin = request.headers.get('origin') || '';
  const allowed = ALLOWED_ORIGINS.has(origin);
  const headers = new Headers({
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-community-authorization, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  });
  if (allowed) headers.set('Access-Control-Allow-Origin', origin);
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

  if (!allowed) return reply({ error: 'origin_denied' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);

  const url = env('SUPABASE_LOCAL_URL') || env('SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return reply({ error: 'service_unavailable' }, 503);

  let input: Record<string, unknown>;
  try {
    input = await readJsonBody(request);
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'request_too_large') return reply({ error: 'request_too_large' }, 413);
    return reply({ error: 'invalid_request' }, 400);
  }

  const playerKey = typeof input.player_key === 'string' ? input.player_key : '';
  if (!/^[a-zA-Z0-9_-]{32,128}$/.test(playerKey)) return reply({ error: 'invalid_score' }, 400);

  const nick = validateRaceNickname(input.nickname);
  if (!nick.ok) return reply({ error: nick.error }, 400);

  const lapMs = Array.isArray(input.lap_ms) ? input.lap_ms : null;
  if (
    !lapMs
    || lapMs.length !== 2
    || !lapMs.every((t): t is number => Number.isSafeInteger(t) && t >= 60000 && t <= 600000)
  ) {
    return reply({ error: 'invalid_score' }, 400);
  }

  const totalMs = input.total_ms;
  const bestLapMs = input.best_lap_ms;
  const version = input.version === undefined ? '2' : input.version;
  if (
    !Number.isSafeInteger(totalMs)
    || (totalMs as number) < 120000
    || (totalMs as number) > 1200000
    || Math.abs(lapMs[0] + lapMs[1] - (totalMs as number)) > 1500
    || bestLapMs !== Math.min(lapMs[0], lapMs[1])
    || version !== '2'
  ) {
    return reply({ error: 'invalid_score' }, 400);
  }

  const clientIp = extractClientIp(request);
  const turnstileSecret = (env('RACE_TURNSTILE_SECRET_KEY') || env('TURNSTILE_SECRET_KEY') || '').trim();
  if (turnstileSecret) {
    const captchaToken = typeof input.captcha_token === 'string' ? input.captcha_token.trim() : '';
    if (!captchaToken || captchaToken.length > 4096) {
      return reply({ error: 'captcha_required' }, 400);
    }
    const verified = await verifyTurnstile(captchaToken, turnstileSecret, clientIp, fetcher);
    if (!verified.ok) return reply({ error: verified.error }, verified.status);
  }

  try {
    const ipHash = clientIp ? await hashIp(clientIp, env('RACE_IP_SALT') || key) : null;
    const response = await fetcher(`${url}/rest/v1/rpc/race_submit_score`, {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_player_key: playerKey,
        p_nickname: nick.value,
        p_lap_ms: lapMs,
        p_total_ms: totalMs,
        p_best_lap_ms: bestLapMs,
        p_version: '2',
        p_ip_hash: ipHash,
      }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const pgCode = typeof data?.code === 'string' ? data.code : '';
      const pgMessage = typeof data?.message === 'string' ? data.message : '';
      if (pgCode === '54000') {
        if (pgMessage.includes('ip rate limited')) return reply({ error: 'ip_rate_limited' }, 429);
        if (pgMessage.includes('global rate limited')) return reply({ error: 'global_rate_limited' }, 429);
        return reply({ error: 'too_many_submissions' }, 429);
      }
      if (['22023', '23514', '22P02'].includes(pgCode)) {
        return reply({ error: 'invalid_score' }, 400);
      }
      return reply({ error: 'service_unavailable' }, 503);
    }

    return reply({ best: data?.best ?? null }, 200);
  } catch {
    return reply({ error: 'service_unavailable' }, 503);
  }
}

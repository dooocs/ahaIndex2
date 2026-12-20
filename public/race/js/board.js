// 成绩榜：个人最佳 + 总榜。数据在社区库（阿里云 Supabase）的 race_scores 表 / race_leaderboard 视图里：
//   - 读取总榜与个人最佳：浏览器用公开 key 只读 PostgREST（race_leaderboard）。
//   - 提交成绩：免登录走 Edge Function（/functions/v1/meet-api/race），由服务端做来源检查、昵称过滤、
//     Turnstile 人机验证（配置时）以及单玩家 / 单 IP / 全局限流（见 sql/race/003_race_scores_edge_guard.sql）。
// 外层页面（src/pages/race.astro）通过 postMessage 把 { url, key, captchaKey } 交给这里；直接打开 app.html 时只有本机最佳。
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 无痕模式等，忽略 */ } },
};

const CONTROL_OR_INVISIBLE = /[\u0000-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF]/;
const HAS_VISIBLE_TOKEN = /[\p{L}\p{N}]/u;
const URL_OR_DOMAIN = /(?:https?:\/\/|www\.|(?:^|[^a-z0-9-])(?:t\.me|wa\.me)\/|[a-z0-9-]+\.(?:com|cn|net|org|vip|top|xyz|cc|me|io|gg|tv|app|site|shop|icu|link|club|live|fun|bet|win|pro|work|info|biz|co)(?:$|[^a-z0-9]))/i;

let cfg = null, cfgWait = null;
const ready = new Promise(res => { cfgWait = res; });
setTimeout(() => cfgWait(null), 4000);          // 4 秒内没收到配置就当没有服务器
addEventListener('message', e => {
  if (e.origin !== location.origin || (parent && e.source !== parent) || !e.data || e.data.type !== 'race:config') return;
  const r = e.data.rest;
  if (r && typeof r.url === 'string' && typeof r.key === 'string') {
    cfg = {
      url: r.url.replace(/\/+$/, ''),
      key: r.key,
      captchaKey: typeof r.captchaKey === 'string' ? r.captchaKey.trim() : '',
    };
    cfgWait(cfg);
  }
});
export const online = () => ready.then(c => !!c);
export const captchaSiteKey = () => ready.then(c => (c && c.captchaKey) || '');

// 玩家身份：本机随机密钥（只在上传时发出，服务器存它的 sha256），以及哈希后的 id（用来查自己的成绩）
function playerKey() {
  let k = LS.get('race.player');
  if (!k || k.length < 32) {
    const a = new Uint8Array(24); crypto.getRandomValues(a);
    k = 'p' + Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
    LS.set('race.player', k);
  }
  return k;
}
async function playerId() {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(playerKey()));
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
}
export const nickname = () => LS.get('race.nick') || '';
export const setNickname = n => LS.set('race.nick', n);

// 客户端昵称预校验（最终以服务端 sql/race/edge.ts 为准）
export function validateNickname(raw) {
  if (typeof raw !== 'string' || CONTROL_OR_INVISIBLE.test(raw)) return false;
  const trimmed = raw.trim();
  const len = [...trimmed].length;
  if (len < 1 || len > 12 || !HAS_VISIBLE_TOKEN.test(trimmed)) return false;
  const half = trimmed.replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).toLowerCase();
  if (URL_OR_DOMAIN.test(half)) return false;
  const compact = half.replace(/[\s._\-+*·•|/\\~`'".,!?()[\]{}<>]+/g, '');
  if (/\d{7,}/.test(compact)) return false;
  return true;
}

// 本机最佳（离线也有）
export function localBest() { try { return JSON.parse(LS.get('race.best.v2') || 'null'); } catch { return null; } }
export function saveLocalBest(total, lap) {
  const b = localBest() || {};
  const out = { total: Math.min(b.total ?? Infinity, total), lap: Math.min(b.lap ?? Infinity, lap) };
  LS.set('race.best.v2', JSON.stringify(out));
  return { out, newTotal: total < (b.total ?? Infinity), newLap: lap < (b.lap ?? Infinity) };
}

function authHeaders(key, extra = {}) {
  const headers = { apikey: key, 'Content-Type': 'application/json', ...extra };
  if (key && !key.startsWith('sb_publishable_')) headers.Authorization = `Bearer ${key}`;
  return headers;
}

async function requestJson(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    cache: 'no-store',
    signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined,
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`, code = '';
    try {
      const j = await res.json();
      if (j && typeof j.error === 'string') { code = j.error; msg = j.error; }
      else if (j && typeof j.message === 'string') msg = j.message;
    } catch { /* 不是 JSON */ }
    const err = new Error(msg);
    err.status = res.status;
    if (code) err.code = code;
    throw err;
  }
  return res.status === 204 || res.status === 201 ? null : res.json();
}

async function rest(path, opts = {}) {
  const c = await ready;
  if (!c) throw new Error('offline');
  return requestJson(`${c.url}/rest/v1/${path}`, {
    ...opts,
    headers: authHeaders(c.key, opts.headers || {}),
  });
}

// 免登录上传一场成绩（两圈），走 Edge Function 校验并限流，返回服务器上的个人最佳和名次
export async function submit({ nick, laps, captchaToken = '' }) {
  const c = await ready;
  if (!c) throw new Error('offline');
  const cleanNick = String(nick || '').trim();
  if (!validateNickname(cleanNick)) {
    const err = new Error('invalid_nickname');
    err.code = 'invalid_nickname';
    throw err;
  }
  const lap_ms = laps.map(t => Math.round(t * 1000));
  const total_ms = lap_ms.reduce((a, b) => a + b, 0);
  const payload = {
    player_key: playerKey(),
    nickname: cleanNick,
    lap_ms,
    total_ms,
    best_lap_ms: Math.min(...lap_ms),
    version: '2',
  };
  if (captchaToken) payload.captcha_token = captchaToken;
  const data = await requestJson(`${c.url}/functions/v1/meet-api/race`, {
    method: 'POST',
    headers: authHeaders(c.key),
    body: JSON.stringify(payload),
  });
  return data && data.best ? data.best : myBest();
}

// 我在总榜上的最佳（含名次）；没交过成绩返回 null
export async function myBest() {
  const id = await playerId();
  const rows = await rest(`race_leaderboard?select=rank,nickname,total_ms,best_lap_ms,created_at&player_id=eq.${id}`);
  return rows && rows[0] ? rows[0] : null;
}
// 总榜前 n 名
export async function top(n = 50) {
  const rows = await rest(`race_leaderboard?select=rank,player_id,nickname,total_ms,best_lap_ms,created_at&order=rank.asc&limit=${n}`);
  const me = await playerId();
  return rows.map(r => ({ ...r, me: r.player_id === me }));
}
// 把服务器的拒绝原因翻成人话
export function why(err) {
  const m = String((err && (err.code || err.message)) || '');
  if (m === 'offline' || m === 'origin_denied') return '排行榜要在向上研究所站内（amazingindex.com/race）打开才能上传';
  if (m === 'captcha_required') return '请先完成下方安全验证再上传成绩';
  if (m === 'captcha_failed') return '安全验证未通过，请重新验证后再试';
  if (m === 'captcha_unavailable') return '安全验证暂时不可用，请稍后再试';
  if (m === 'invalid_nickname') return '昵称需为 1–12 个字，不能含网址、联系方式或敏感词';
  if (m === 'too_many_submissions' || /too many submissions/.test(m)) return '刚交过一次成绩，等一分多钟再交';
  if (m === 'ip_rate_limited') return '当前网络提交太频繁了，请 10 分钟后再试';
  if (m === 'global_rate_limited') return '现在提交成绩的人太多了，请稍后再试';
  if (m === 'invalid_score' || m === 'invalid_request' || /check|violates/.test(m)) return '这条成绩没通过校验，没有上传';
  if (err && err.status === 404 || /does not exist|Could not find the table|schema cache/.test(m)) return '排行榜还没开放，成绩已记在本机';
  return '网络不太好，成绩没传上去，稍后可以再试';
}

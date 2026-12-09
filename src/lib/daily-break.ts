export interface BreakPhoto {
  id: string; src: string; caption: string; credit: string; license: string; source_url: string; license_url: string;
}
export interface DailyBreak {
  edition_date: string; revision: number; template_key: 'daily_break_v1';
  portrait: BreakPhoto; pet: BreakPhoto; joke: {id: string; text: string};
}
const formatter = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit'});
export function shanghaiDate(now = new Date()) { return formatter.format(now); }

export function breakInsertAfter(numberOfPosts: number) { return Math.min(3, numberOfPosts); }

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const hasText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
function httpsLink(raw: unknown) {
  if (!hasText(raw)) return false;
  try { const u = new URL(raw); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; }
}
function validPhoto(p: unknown): p is BreakPhoto {
  return isRecord(p) && ['id','caption','credit','license'].every(k => hasText(p[k])) && hasText(p.src)
    && /^https:\/\/www\.amazingindex\.com\/media\/daily-break\/[0-9a-f]{64}\.(?:jpe?g|png|webp)$/.test(p.src)
    && httpsLink(p.source_url) && httpsLink(p.license_url);
}
export function validBreak(v: unknown, date = shanghaiDate()): v is DailyBreak {
  return isRecord(v) && v.template_key === 'daily_break_v1' && v.edition_date === date
    && Number.isSafeInteger(v.revision) && Number(v.revision) > 0 && validPhoto(v.portrait) && validPhoto(v.pet)
    && isRecord(v.joke) && hasText(v.joke.id) && hasText(v.joke.text);
}

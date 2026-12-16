// Discovery is deliberately separate from the verified offers used by the homepage.
export type Candidate = {
  id:string; group:'api'|'saas'|'host'|'edu'|'deal'; name:string; use:string;
  domain:string; url:string; quota:string; cycle:string; check:string; summary:string;
  source:'index'|'provider'|'pack'|'issuer'|'news'; until:number; seen:string;
};
const ttl = 3 * 86400000;
const sources: Record<Candidate['source'],string> = {
  index:'开发者目录', provider:'服务商资料', pack:'GitHub 学生包', issuer:'活动原文', news:'第三方线索'
};
export function sourceName(row:Candidate) { return sources[row.source]; }

export function candidateItems(input:unknown, pool:'free'|'deals', now:number):Candidate[] {
  const data = input as {version?:number;checkedAt?:string;candidates?:Candidate[]};
  if (data?.version!==1 || !Array.isArray(data.candidates)) return [];
  const seen=data.checkedAt, start=Date.parse(seen||'');
  if (!seen || !Number.isFinite(start) || start>now || start+ttl<=now) return [];
  const ids = new Set<string>();
  const groups=pool==='free'?['api','host','saas']:['edu','deal'];
  const rows: Candidate[]=[];
  for (const r of data.candidates) {
    if (!r || !groups.includes(r.group) || typeof r.id!=='string' || !/^[a-f0-9]{24}$/.test(r.id) || ids.has(r.id)) continue;
    if (![r.name,r.use,r.domain,r.url,r.quota,r.cycle,r.check,r.summary,r.source].every(
      x=>typeof x==='string' && x.length<=350 && !/[<>\u0000-\u001f\u202a-\u202e]/.test(x))) continue;
    if (!r.name.trim() || !r.use || !r.check || !Object.hasOwn(sources,r.source) ||
        !/^(?:[a-z0-9-]+\.)+[a-z]{2,24}$/.test(r.domain) ||
        !/^https:\/\/[a-z0-9.-]+\/[a-zA-Z0-9_./~-]*(?:#[a-zA-Z0-9_-]+)?$/.test(r.url) ||
        /\/\.{1,2}(?:\/|$)/.test(r.url)) continue;
    const host = r.url.split('/')[2];
    if (r.source==='index') {
      if (!/^https:\/\/github\.com\/ripienaar\/free-for-dev\/blob\/(?:master|[a-f0-9]{40})\/README\.md(?:#L[1-9]\d*)?$/.test(r.url)) continue;
    } else if (host!==r.domain || !host.includes('.') || host.endsWith('.local') || host.endsWith('.internal')) continue;
    if (r.source==='pack' && !/^https:\/\/education\.github\.com\/pack#[a-z0-9-]+$/.test(r.url)) continue;
    if ((pool==='free' && !['index','provider'].includes(r.source)) ||
        (pool==='deals' && !['news','issuer','pack'].includes(r.source))) continue;
    const until = Math.min(start + (pool==='free'?ttl:86400000), r.until);
    if (!Number.isFinite(r.until) || !(until>now)) continue;
    const {id,group,name,use,domain,url,quota,cycle,check,summary,source}=r;
    ids.add(id);
    rows.push({id,group,name,use,domain,url,quota,cycle,check,summary,source,until,seen});
  }
  return rows;
}
export type Mark = 'yes'|'no';
export function toCsv(rows:string[][]) {
  return '\uFEFF'+rows.map(row=>row.map(x=>{
    const v=/^\s*[=+@-]/.test(x)?"'"+x:x;
    return '"'+v.replaceAll('"','""')+'"';
  }).join(',')).join('\r\n');
}

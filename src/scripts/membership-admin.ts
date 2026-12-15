import { communityClient } from '../lib/community-client';
import { memberRequest } from '../lib/membership-client';
import { memberError, type Perk } from '../lib/membership';

function setup() {
  const panel = document.querySelector<HTMLDetailsElement>('[data-membership-admin]');
  if (!panel || panel.dataset.bound) return;
  panel.dataset.bound = 'true';
  const form = panel.querySelector<HTMLFormElement>('[data-campaign]')!;
  const issued = panel.querySelector<HTMLElement>('[data-issued-code]')!;
  const result = panel.querySelector<HTMLElement>('[data-admin-status]')!;
  const list = panel.querySelector('[data-active-campaigns]')!;
  const issue = panel.querySelector<HTMLButtonElement>('[data-issue]')!;
  const abort = new AbortController();
  const options = {signal:abort.signal};
  let token: string | undefined;
  let version = 0;
  function reset() {
    version++;
    token = undefined;
    panel!.hidden = true;
    panel!.open = false;
    result.textContent = issued.textContent = '';
    list.replaceChildren();
    form.reset();
  }
  async function check() {
    const current = ++version;
    const key = (await communityClient?.auth.getSession())?.data.session?.access_token;
    if (!key || current !== version || key === token) return;
    try {
      const access = await memberRequest<{owner:boolean}>('access',key);
      if (current !== version || !access.owner) return;
      token = key;
      panel!.hidden = false;
      document.dispatchEvent(new Event('membership:reload'));
    } catch { if (current === version) reset(); }
  }
  async function submit(button: HTMLButtonElement, action: string, input: Record<string,unknown> = {}) {
    if (button.disabled || !token) return;
    const key = token;
    button.disabled = true;
    result.textContent = '正在提交…';
    try {
      const response = await memberRequest<{code?:string}>(action,key,input);
      if (token !== key) return;
      if (action === 'issue') {
        issued.textContent = response.code || '';
        result.textContent = '已生成一次性年卡兑换码。';
      } else {
        if (action === 'publish') form.reset();
        result.textContent = action === 'publish' ? '会员福利已发布。' : '该福利已下线。';
        document.dispatchEvent(new Event('membership:reload'));
      }
    } catch (e) {
      if (key === token) {
        if (e instanceof Error && ['owner_required','login_required'].includes(e.message)) reset();
        else result.textContent = memberError(e);
      }
    } finally { button.disabled = false; }
  }
  issue.addEventListener('click', () => {
    if (!issued.textContent || window.confirm('继续生成将隐藏上一个兑换码，确认已复制保存？')) void submit(issue,'issue');
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const {end,...values} = Object.fromEntries(new FormData(form));
    void submit(form.querySelector('button')!,'publish',{...values, endsAt:String(end) + 'T23:59:59.999+08:00'});
  });
  document.addEventListener('membership:catalog', event => {
    if (!token) return;
    const perks = (event as CustomEvent<Perk[]>).detail;
    list.replaceChildren(...perks.map(perk => {
      const item = document.createElement('div');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '下线';
      button.addEventListener('click', () => {
        if (window.confirm('确认下线「' + perk.title + '」？已保存的卡券也将隐藏。')) void submit(button,'retire',{id:perk.id});
      });
      item.append(perk.title,button);
      return item;
    }));
    if (!perks.length) list.textContent = '暂无已发布的福利。';
  }, options);
  document.addEventListener('membership:reset',reset,options);
  document.addEventListener('membership:change',check,options);
  document.addEventListener('astro:before-swap', () => {reset(); abort.abort();}, {once:true});
  if (document.body.dataset.memberState) void check();
}
document.addEventListener('astro:page-load',setup);
setup();

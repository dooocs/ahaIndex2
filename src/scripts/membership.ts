import { membershipTerms } from '../lib/membership-terms';
import { communityClient } from '../lib/community-client';
import { memberRequest } from '../lib/membership-client';
import { formatDay, memberError, type Membership, type WalletItem } from '../lib/membership';

const all = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelectorAll<T>(s);
const one = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s);
let token: string | undefined;
let revision = 0;
let timer: number | undefined;

function display(state?: Membership, ready = true) {
  window.clearTimeout(timer);
  const expiry = state?.expiresAt;
  const active = Boolean(state?.active && expiry);
  all('[data-member]').forEach(el => el.hidden = !active);
  all('[data-nonmember]').forEach(el => el.hidden = active);
  all<HTMLTimeElement>('[data-expires]').forEach(el => {
    el.dateTime = expiry || '';
    el.textContent = active && expiry ? formatDay(expiry) : '';
  });
  all<HTMLAnchorElement>('[data-membership-link]').forEach(link => {
    link.classList.toggle('is-pro', active);
    link.querySelector('span')!.textContent = active ? 'Pro' : '会员';
    link.href = active ? '/membership#wallet' : '/membership';
    link.setAttribute('aria-label', active ? 'Pro 会员，我的卡券' : '会员');
  });
  all('[data-guest]').forEach(el => el.hidden = Boolean(token));
  all('[data-signed-in]').forEach(el => el.hidden = !token);
  if (!active) {
    ++walletRequest;
    one('[data-wallet-items]')?.replaceChildren();
  }
  if (!ready) return;
  document.body.dataset.memberState = active ? 'active' : 'visitor';
  document.dispatchEvent(new Event('membership:change'));
  if (active && expiry) {
    const remaining = Date.parse(expiry) - Date.now();
    timer = window.setTimeout(() => void refresh(), remaining > 0 ? Math.min(remaining + 200, 3600000) : 60000);
  }
}

function clearPrivate() {
  all('[data-wallet-items], [data-wallet-message], [data-activation-message], [data-membership-status]').forEach(el => el.textContent = '');
  all<HTMLFormElement>('.pro-dialog form').forEach(el => el.reset());
  clearCheckout();
  document.dispatchEvent(new Event('membership:reset'));
  display(undefined,false);
  delete document.body.dataset.memberState;
}

// The tab remembers only when it opened checkout. Account binding and
// payment verification always happen in the Function.
const pendingKey = 'membership:checkout-started';
function takePendingCheckout() {
  if (!one('[data-membership-page]') || document.hidden) return false;
  try {
    const started = Number(sessionStorage.getItem(pendingKey));
    sessionStorage.removeItem(pendingKey);
    return started > 0 && Date.now() - started < 60 * 60 * 1000;
  } catch { return false; }
}

async function refresh() {
  const version = ++revision;
  const session = (await communityClient?.auth.getSession())?.data.session;
  if (version !== revision) return;
  const changed = token !== session?.access_token;
  if (changed) {
    token = session?.access_token;
    clearPrivate();
  }
  const note = one('[data-membership-status]');
  if (note) note.hidden = true;
  try {
    const returning = token && takePendingCheckout();
    const message = one('[data-checkout-message]');
    if (returning && message) message.textContent = '正在核对爱发电订单…';
    const previousExpiry = one<HTMLTimeElement>('[data-member] [data-expires]')?.dateTime;
    const state = token ? await memberRequest<Membership>(returning ? 'reconcile' : 'status', token)
      .catch(err => {
        if (!returning) throw err;
        return memberRequest<Membership>('status', token);
      }) : undefined;
    if (version !== revision) return;
    display(state);
    if (returning && message) {
      if (state?.active && state.expiresAt && state.expiresAt !== previousExpiry) {
        one<HTMLDialogElement>('[data-checkout-dialog][open]')?.close();
      } else {
        message.textContent = '暂未核对到新付款。如已支付，请用订单号核对。';
      }
    }
  } catch (e) {
    if (version !== revision) return;
    display();
    if (note) { note.hidden = false; note.textContent = memberError(e); }
  }
  if (changed && one<HTMLDialogElement>('[data-wallet-dialog]')?.open && token) void loadWallet();
  if (changed && one<HTMLDialogElement>('[data-checkout-dialog]')?.open && token) void prepareCheckout();
  followHash();
}

function walletRow(item: WalletItem) {
  const row = document.createElement('article');
  const title = document.createElement('h3');
  title.textContent = item.title;
  const code = document.createElement('code');
  code.textContent = item.code;
  const details = document.createElement('p');
  details.textContent = item.details;
  const expires = document.createElement('p');
  const expired = !item.code || Date.parse(item.endsAt) <= Date.now();
  expires.textContent = (expired ? '已过期 · ' : '有效期至 ') + formatDay(item.endsAt);
  row.append(title, details, expires);
  if (!expired && item.code) {
    const value = item.code;
    row.append(code);
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = '复制券码';
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(value); copy.textContent = '已复制'; }
      catch { copy.textContent = '请选中券码复制'; }
    });
    row.append(copy);
    if (item.url.startsWith('https://')) {
      const link = document.createElement('a');
      link.href = item.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = '去使用 ↗';
      row.append(link);
    }
  }
  return row;
}

let walletRequest = 0;
async function loadWallet() {
  const items = one('[data-wallet-items]');
  const msg = one('[data-wallet-message]');
  if (!items || !msg || !token) return;
  const id = ++walletRequest;
  const current = token;
  const valid = () => current === token && walletRequest === id && items.isConnected;
  msg.textContent = '正在读取卡券…';
  try {
    const { cards } = await memberRequest<{ cards: WalletItem[] }>('wallet', token);
    if (!valid()) return;
    items.replaceChildren(...cards.map(walletRow));
    msg.textContent = cards.length ? '' : '暂无卡券。可在福利页查看并保存通用优惠码。';
  } catch (e) { if (valid()) msg.textContent = memberError(e); }
}

type CheckoutOption = {years:number; checkout:string; price?:number};
let options: CheckoutOption[] = [];
function chooseTerm() {
  const link = one<HTMLAnchorElement>('[data-checkout-link]')!;
  const selected = Number(one<HTMLInputElement>('[name=term]:checked')?.value);
  const offer = options.find(t => t.years === selected);
  const term = membershipTerms.find(t => t.years === selected);
  if (!offer || !term) {
    link.removeAttribute('href');
    link.textContent = '请选择会员期限';
    return;
  }
  link.href = offer.checkout;
  link.textContent = '前往爱发电支付 ¥' + (offer.price ?? term.price).toFixed(2) + ' ↗';
}

let checkoutRequest = 0;
function clearCheckout() {
  ++checkoutRequest;
  options = [];
  one('[data-checkout-info]')?.setAttribute('hidden','');
  one('[data-checkout-link]')?.removeAttribute('href');
  one('[data-reference]')?.replaceChildren();
  one('[data-checkout-message]')?.replaceChildren();
  const button = one('[data-copy-reference]');
  if (button) button.textContent = '复制识别码';
}

async function prepareCheckout() {
  const message = one('[data-checkout-message]')!;
  if (!token) return;
  const id = ++checkoutRequest;
  message.textContent = '正在获取识别码…';
  try {
    const data = await memberRequest<{reference: string; checkout: string | null; options?: CheckoutOption[]}>('checkout',token);
    if (id !== checkoutRequest) return;
    one('[data-reference]')!.textContent = data.reference;
    options = data.options ?? (data.checkout ? [{years:1,checkout:data.checkout}] : []);
    all('[data-checkout-info] [data-term]').forEach(el => {
      const term = membershipTerms.find(t => t.years === Number(el.dataset.term))!;
      const offer = options.find(t => t.years === term.years);
      el.hidden = !offer;
      el.querySelector('input')!.checked = Boolean(offer && term.years === 1);
      el.querySelector('strong')!.textContent = '¥' + (offer?.price ?? term.price).toFixed(2);
    });
    // Never select a more expensive term on behalf of the buyer.
    one('[data-year-notice]')!.hidden = options.some(t => t.years === 1);
    chooseTerm();
    one('[data-checkout-info]')!.hidden = false;
    message.textContent = '';
  } catch (e) { if (id === checkoutRequest) message.textContent = memberError(e); }
}

function chooseMode(order: boolean) {
  one('[data-activation-form]')!.hidden = order;
  one('[data-order-form]')!.hidden = !order;
  one('[data-activation-message]')!.textContent = '';
  all('[data-mode]').forEach(btn => btn.setAttribute('aria-pressed',String(btn.dataset.mode === (order ? 'order' : 'code'))));
  if (token) one(order ? '#order-no' : '#activation-code')?.focus();
}
type Dialog = 'activate' | 'wallet' | 'checkout';
const dialogNames = {activate:'activation',wallet:'wallet',checkout:'checkout'};
function openDialog(kind: Dialog, order = false) {
  const dialog = one<HTMLDialogElement>('[data-' + dialogNames[kind] + '-dialog]');
  if (!dialog || dialog.open) return;
  if (kind === 'checkout' && document.body.dataset.payment !== 'on') {
    if (document.body.dataset.payment === 'off') openDialog('activate');
    return;
  }
  all<HTMLDialogElement>('dialog[open]').forEach(other => other.close());
  dialog.showModal();
  if (kind === 'wallet' && token) void loadWallet();
  if (kind === 'activate') chooseMode(order && document.body.dataset.payment === 'on');
  if (kind === 'checkout') void prepareCheckout();
}
function followHash() {
  if (!document.body.dataset.memberState) return;
  if (location.hash === '#activate') openDialog('activate');
  else if (location.hash === '#wallet') openDialog('wallet');
  else if (location.hash === '#checkout') openDialog('checkout');
}

function bindPage() {
  const root = one('[data-membership-page]');
  if (!root || root.dataset.bound) return;
  root.dataset.bound = '1';
  all('[data-activate]').forEach(btn => btn.addEventListener('click', () => openDialog('activate')));
  all('[data-wallet]').forEach(btn => btn.addEventListener('click', event => { event.preventDefault(); openDialog('wallet'); }));
  all('[data-mode]').forEach(btn => btn.addEventListener('click', () => chooseMode(btn.dataset.mode === 'order')));
  all('[data-checkout]').forEach(el => el.addEventListener('click', () => openDialog('checkout')));
  all('[name=term]').forEach(el => el.addEventListener('change', chooseTerm));
  one('[data-verify-renewal]')!.addEventListener('click', () => openDialog('activate', true));
  one('[data-check-order]')!.addEventListener('click', () => openDialog('activate',true));
  one('[data-checkout-link]')!.addEventListener('click', () => {
    try { sessionStorage.setItem(pendingKey, String(Date.now())); } catch { /* Manual order checks remain available. */ }
  });
  const copy = one('[data-copy-reference]')!;
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(one('[data-reference]')!.textContent || ''); copy.textContent = '已复制'; }
    catch { copy.textContent = '请选中识别码复制'; }
  });
  all<HTMLDialogElement>('.pro-dialog').forEach(dialog => {
    dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      if (dialog.hasAttribute('data-wallet-dialog')) ++walletRequest;
      if (dialog.hasAttribute('data-checkout-dialog')) clearCheckout();
      dialog.querySelectorAll('form').forEach(f => f.reset());
      dialog.querySelectorAll('[role="status"], [data-wallet-items]').forEach(el => el.replaceChildren());
      const kind = Object.keys(dialogNames).find(k => dialog.hasAttribute('data-' + dialogNames[k as Dialog] + '-dialog'));
      if (location.hash === '#' + kind) history.replaceState(history.state, '', location.pathname + location.search);
    });
  });
  all<HTMLFormElement>('[data-activation-form],[data-order-form]').forEach(form => {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const input = form.querySelector('input')!;
      const button = form.querySelector('button')!;
      const msg = one('[data-activation-message]')!;
      const order = input.name === 'order';
      if (button.disabled || !token) return;
      if (!input.value.trim()) { msg.textContent = order ? '请输入订单号。' : '请输入兑换码。'; input.focus(); return; }
      const current = token;
      button.disabled = true;
      msg.textContent = '正在核验…';
      try {
        const state = await memberRequest<Membership & { alreadyUsed?: boolean }>(
          order ? 'order' : 'activate', current, { [input.name]: input.value.trim() });
        if (current !== token || !form.isConnected) return;
        input.value = '';
        ++revision;
        display(state);
        form.closest('dialog')?.close();
        const note = one('[data-membership-status]')!;
        note.textContent = order ? '订单已核对，请查看会员到期日。' : state.alreadyUsed ? '该兑换码已在当前账号使用过。' : '年卡已激活。';
        note.hidden = false;
      } catch (e) { if (current === token) msg.textContent = memberError(e); }
      finally { button.disabled = false; }
    });
  });
}

let mounted: HTMLElement | null = null;
function start() {
  if (mounted === document.body) return;
  mounted = document.body;
  bindPage();
  void refresh();
}
communityClient?.auth.onAuthStateChange((event, session) => {
  if (event === 'INITIAL_SESSION' || session?.access_token === token) return;
  ++revision;
  token = undefined;
  clearPrivate();
  window.setTimeout(() => void refresh(), 0);
});
document.addEventListener('membership:catalog', () => {
  if (location.hash === '#checkout') followHash();
  if (document.body.dataset.payment === 'off') {
    one<HTMLDialogElement>('[data-checkout-dialog][open]')?.close();
    if (one('[data-activation-dialog][open]')) chooseMode(false);
  }
});
document.addEventListener('astro:page-load', start);
document.addEventListener('astro:before-swap', () => { ++revision; ++walletRequest; clearPrivate(); });
window.addEventListener('hashchange', followHash);
window.addEventListener('pagehide', () => {
  mounted = null;
  token = undefined;
  ++revision;
  ++walletRequest;
  clearPrivate();
});
window.addEventListener('pageshow', e => { if (e.persisted) start(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && communityClient) void refresh(); });
start();

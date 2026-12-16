import { communityClient } from '../lib/community-client';
import { isCurrent } from '../lib/deals';
import { memberRequest } from '../lib/membership-client';
import { formatDay, memberError, type Perk } from '../lib/membership';

const get = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector);
let catalog: Perk[] = [];
let selected: Perk | undefined;
let generation = 0;
let view = 0;
const isMember = () => document.body.dataset.memberState === 'active';

function clearCoupon() {
  ++view;
  selected = undefined;
  get('[data-coupon]')?.setAttribute('hidden','');
  get('[data-coupon-code]')?.replaceChildren();
  get('[data-perk-use]')?.removeAttribute('href');
  get('[data-perk-message]')?.replaceChildren();
}

async function show(perk: Perk) {
  const modal = get<HTMLDialogElement>('[data-perk-dialog]');
  if (!modal) return;
  // Read private voucher data only on the page without advertising and analytics scripts.
  if (isMember() && !get('[data-membership-page]')) {
    location.assign('/membership#perk-' + perk.id);
    return;
  }
  clearCoupon();
  selected = perk;
  get('#perk-dialog-title')!.textContent = perk.title;
  get('[data-perk-intro]')!.textContent = perk.details;
  get('[data-perk-date]')!.textContent = '有效期至 ' + formatDay(perk.endsAt);
  modal.showModal();
  if (!isMember()) return;
  const current = view;
  const msg = get('[data-perk-message]')!;
  const save = get<HTMLButtonElement>('[data-save]')!;
  msg.textContent = '正在读取优惠码…';
  try {
    const token = (await communityClient?.auth.getSession())?.data.session?.access_token;
    if (view !== current) return;
    const result = await memberRequest<{code: string; url: string; saved: boolean}>('reveal', token, {id:perk.id});
    if (view !== current || !modal.open) return;
    get('[data-coupon-code]')!.textContent = result.code;
    get('[data-perk-copy]')!.textContent = '复制优惠码';
    get<HTMLAnchorElement>('[data-perk-use]')!.href = result.url;
    save.disabled = result.saved;
    save.textContent = result.saved ? '已保存到我的卡券' : '保存到我的卡券';
    get('[data-coupon]')!.hidden = false;
    msg.textContent = '';
  } catch (e) { if (view === current) msg.textContent = memberError(e); }
}

function offerButton(perk: Perk, compact: boolean) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'perk-line';
  button.dataset.proPerk = perk.id;
  const title = document.createElement('span');
  title.textContent = perk.title;
  title.title = perk.title;
  const badge = document.createElement('small');
  badge.textContent = '会员';
  button.append(title, badge);
  if (!compact) {
    const details = document.createElement('p');
    details.textContent = perk.details;
    button.append(details);
  }
  button.addEventListener('click', () => void show(perk));
  return button;
}

function renderPerks() {
  const now = Date.now();
  const offers = catalog.filter(o => Date.parse(o.endsAt) > now);
  if (selected && !offers.some(p => p.id === selected?.id)) get<HTMLDialogElement>('[data-perk-dialog]')?.close();
  const preview = get('[data-perk-preview]');
  if (preview) {
    const list = preview.querySelector('[data-perk-list]')!;
    const until = Number(preview.dataset.until);
    const checked = Date.parse(preview.dataset.checked || '') || 0;
    const rows = [...list.querySelectorAll<HTMLElement>('[data-public-perk]')].map(el => ({
      el, at: checked, valid: isCurrent(Number(el.dataset.until ?? until), el.dataset.end || null, now),
    }));
    for (const perk of offers) {
      rows.push({ el: offerButton(perk, true), at: Date.parse(perk.publishedAt), valid: true });
    }
    rows.sort((a,b) => b.at - a.at);
    let count = 0;
    for (const row of rows) row.el.hidden = !row.valid || ++count > 3;
    list.replaceChildren(...rows.map(row => row.el));
    preview.querySelector<HTMLElement>('[data-perk-empty]')!.hidden = count > 0;
  }
  const group = get('[data-pro-catalog]');
  if (group) {
    group.hidden = offers.length === 0;
    group.querySelector('[data-pro-list]')!.replaceChildren(...offers.map(o => offerButton(o, false)));
  }
}

function followPerk() {
  if (!get('[data-membership-page]') || !document.body.dataset.memberState || get('dialog[open]')) return;
  const perk = catalog.find(o => location.hash === '#perk-' + o.id && Date.parse(o.endsAt) > Date.now());
  if (perk) void show(perk);
}

async function refreshCatalog() {
  const version = ++generation;
  if (!get('[data-perk-dialog], [data-payment-enabled]')) return;
  let payment = false;
  try {
    const data = await memberRequest<{offers: Perk[]; paymentEnabled: boolean}>('catalog');
    if (version !== generation) return;
    catalog = data.offers;
    payment = Boolean(data.paymentEnabled);
  } catch {
    if (version !== generation) return;
    catalog = [];
  }
  document.body.dataset.payment = payment ? 'on' : 'off';
  document.querySelectorAll<HTMLElement>('[data-payment-enabled]').forEach(el => el.hidden = !payment);
  document.querySelectorAll<HTMLElement>('[data-payment-disabled]').forEach(el => el.hidden = payment);
  renderPerks();
  document.dispatchEvent(new CustomEvent('membership:catalog', {detail:catalog}));
  followPerk();
}

async function savePerk() {
  const current = view;
  const perk = selected;
  const button = get<HTMLButtonElement>('[data-save]');
  const msg = get('[data-perk-message]');
  if (!perk || !button || button.disabled || !msg) return;
  button.disabled = true;
  try {
    const token = (await communityClient?.auth.getSession())?.data.session?.access_token;
    if (current !== view) return;
    await memberRequest('save', token, { id: perk.id });
    if (current !== view) return;
    button.textContent = '已保存到我的卡券';
  } catch (error) {
    if (current !== view) return;
    button.disabled = false;
    msg.textContent = memberError(error);
  }
}

function setup() {
  const dialog = get<HTMLDialogElement>('[data-perk-dialog]');
  // The homepage membership card needs payment availability without a perk dialog.
  const target = dialog ?? get('[data-payment-enabled]');
  if (!target || target.dataset.bound) return;
  target.dataset.bound = 'true';
  void refreshCatalog();
  if (!dialog) return;
  dialog.querySelector('[data-perk-close]')!.addEventListener('click', () => dialog.close());
  dialog.querySelectorAll('a[data-astro-reload]').forEach(el => el.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('close', () => {
    clearCoupon();
    if (location.hash.startsWith('#perk-')) history.replaceState(history.state, '', location.pathname + location.search);
  });
  get('[data-save]')!.addEventListener('click', savePerk);
  const copy = get('[data-perk-copy]')!;
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(get('[data-coupon-code]')!.textContent || ''); copy.textContent = '已复制'; }
    catch { copy.textContent = '请选中优惠码复制'; }
  });
  renderPerks();
}
document.addEventListener('membership:reset', () => {
  get<HTMLDialogElement>('[data-perk-dialog][open]')?.close();
  clearCoupon();
});
document.addEventListener('membership:change', () => {
  if (!document.body.dataset.memberState) return;
  if (!isMember() && get('[data-coupon]:not([hidden])')) clearCoupon();
  else if (isMember() && selected && get('[data-coupon][hidden]')) void show(selected);
  else followPerk();
});
document.addEventListener('membership:reload', refreshCatalog);
document.addEventListener('astro:page-load', setup);
document.addEventListener('astro:before-swap', () => { clearCoupon(); catalog = []; ++generation; });
document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshCatalog(); });
window.addEventListener('hashchange', followPerk);
window.addEventListener('pageshow', e => { if (e.persisted) void refreshCatalog(); });
window.setInterval(() => { if (!document.hidden) renderPerks(); }, 60000);
setup();

function publicUrl(value: string | undefined, allowSitePath = false) {
  const raw = value?.trim();
  if (!raw || /[\\\s]/.test(raw)) return undefined;
  if (allowSitePath && raw.startsWith('/') && !raw.startsWith('//')) return raw;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}
function positiveInt(value: string | undefined, fallback: number) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}
export const opc = {
  enableAdsense: import.meta.env.PUBLIC_ENABLE_ADSENSE === 'true',
  checkoutUrl: publicUrl(import.meta.env.PUBLIC_CHECKOUT_URL),
  wechatQrUrl: publicUrl(import.meta.env.PUBLIC_WECHAT_QR_URL, true),
  wechatId: import.meta.env.PUBLIC_WECHAT_ID?.trim() || undefined,
  foundingPrice: positiveInt(import.meta.env.PUBLIC_FOUNDING_PRICE, 99),
  regularPrice: positiveInt(import.meta.env.PUBLIC_REGULAR_PRICE, 199),
  foundingCap: positiveInt(import.meta.env.PUBLIC_FOUNDING_CAP, 100),
};

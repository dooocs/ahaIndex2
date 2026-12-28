// Centralized affiliate & commercial partner links for editorial guides.
// Defaults to clean official URLs as safe fallbacks so articles can ship immediately
// with zero broken links; replace with approved tracking URLs here and rebuild.
export const AFFILIATE_LINKS = {
  // 1. CodeWeavers International Affiliate (10% on CrossOver+ & CrossOver Life)
  CODEWEAVERS_AFFILIATE_URL: 'https://www.codeweavers.com/crossover',

  // 2. Impact.com (Parallels Desktop 7%–25% & Setapp $25/paid user)
  PARALLELS_IMPACT_URL: 'https://www.parallels.com/products/desktop/trial/',
  SETAPP_IMPACT_URL: 'https://setapp.com/',

  // 3. Dub.co Partner Network (Wispr Flow)
  WISPR_FLOW_DUB_URL: 'https://wisprflow.ai/',

  // 4. 数码荔枝推广联盟 lizhi.shop (支付宝购买正版 Parallels / IDM / Downie 4 / Mac 工具)
  LIZHI_PARALLELS_AFFILIATE_URL: 'https://lizhi.shop/products/parallels-desktop?cid=xcywbyng',
  LIZHI_IDM_AFFILIATE_URL: 'https://lizhi.shop/products/internet-download-manager?cid=xcywbyng',
  LIZHI_DOWNIE_AFFILIATE_URL: 'https://lizhi.shop/products/downie?cid=xcywbyng',
  LIZHI_MAC_AFFILIATE_URL: 'https://lizhi.shop/category/macos?cid=xcywbyng',

  // 5. PikPak Referral Program & 轻量海外 VPS (挂 OpenList / Aria2)
  PIKPAK_PRO_REFERRAL_URL: 'https://mypikpak.com/drive/activity/invited?invitation-code=79377373',
  VPS_AFFILIATE_URL: 'https://www.vultr.com/',
} as const;

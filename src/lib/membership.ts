export type Membership = { active: boolean; expiresAt: string | null };
export type Perk = {
  id: string; title: string; details: string;
  publishedAt: string; endsAt: string;
};
export type WalletItem = Pick<Perk, 'id' | 'title' | 'details' | 'endsAt'> & {
  code: string | null; url: string; savedAt: string;
};

export function formatDay(iso: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(iso)).replaceAll('/', '.');
}

export function memberError(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  switch (message) {
    case 'login_required': return '登录已过期，请重新登录。';
    case 'invalid_code': return '兑换码无效或已使用，请核对后重试。';
    case 'too_many_attempts': return '尝试次数过多，请稍后再试。';
    case 'already_active': return '当前年卡仍在有效期内。';
    case 'inactive': return '请先激活年度会员。';
    case 'unavailable': return '本次活动已结束或已下线。';
    case 'order_mismatch': return '未找到与当前账号匹配的有效年卡订单。请核对订单号，若付款时遗漏留言，请联系我们。';
    case 'payments_disabled': return '爱发电开通暂未开放，请使用兑换码。';
    case 'invalid_campaign': return '请检查有效期和 HTTPS 链接，公开标题和说明中不能包含券码。';
    case 'owner_required': return '当前账号没有管理权限。';
    case 'invalid_request': return '请检查填写的内容。';
    default: return '会员服务暂时无法连接，请稍后重试。';
  }
}

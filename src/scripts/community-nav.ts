import { safeReturnPath } from '../lib/community-model';
import { communityClient } from '../lib/community-client';

function render(signedIn: boolean) {
  const from = location.pathname.replace(/\/+$/, '') === '/login'
    ? new URLSearchParams(location.search).get('next')
    : location.pathname + location.search + location.hash;
  const href = signedIn ? '/account' : `/login?next=${encodeURIComponent(safeReturnPath(from))}`;
  document.querySelectorAll<HTMLAnchorElement>('[data-community-account]').forEach(link => {
    link.textContent = signedIn ? '个人中心' : '登录';
    link.href = href;
  });
}
async function refresh() {
  if (!communityClient) return;
  const { data } = await communityClient.auth.getSession();
  render(Boolean(data.session));
}
communityClient?.auth.onAuthStateChange((_event, session) => render(Boolean(session)));
document.addEventListener('astro:page-load', refresh);
window.addEventListener('hashchange', refresh);
void refresh();

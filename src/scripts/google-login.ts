import type { SupabaseClient } from '@supabase/supabase-js';

type GoogleIdentity = {
  initialize(options: {
    client_id: string; nonce: string; auto_select: false;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(element: HTMLElement, options: Record<string, unknown>): void;
};

function hex(bytes: Uint8Array) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

// Use Google's own button and popup. No Google request until the terms have been accepted.
export function googleLogin(client: SupabaseClient, button: HTMLButtonElement, terms: HTMLInputElement,
  next: string, message: (text: string, error?: boolean) => void, setBusy: (busy: boolean) => void) {
  const container = document.createElement('div');
  container.className = 'google-sign-in';
  container.hidden = true;
  button.after(container);
  const verifier = hex(crypto.getRandomValues(new Uint8Array(32)));
  let disposed = false;
  let ready = false;
  let pending = false;
  let script: HTMLScriptElement | undefined;
  let timer: number | undefined;
  const show = () => {
    button.hidden = ready && terms.checked;
    container.hidden = !button.hidden;
    container.inert = button.disabled;
  };
  const fail = () => {
    if (disposed || ready) return;
    script?.remove();
    script = undefined;
    clearTimeout(timer);
    button.textContent = '重新加载 Google 登录';
    message('暂时无法连接 Google，请重试或使用邮箱登录。', true);
  };
  async function complete({ credential }: { credential: string }) {
    if (disposed || pending || button.disabled || !terms.reportValidity()) return;
    pending = true;
    setBusy(true);
    show();
    message('正在验证 Google 账号…');
    try {
      const { data, error } = await client.functions.invoke('google-login', {
        body: { credential, verifier },
      });
      if (disposed) return;
      if (error || !data?.access_token || !data?.refresh_token) {
        if (error?.context?.status === 403) {
          message('该邮箱需要单独验证，请使用邮箱验证码登录。', true);
          return;
        }
        throw Error('login');
      }
      const result = await client.auth.setSession(data);
      if (disposed) return;
      if (result.error || !result.data.user?.email_confirmed_at) throw Error('session');
      location.replace(next);
    } catch {
      if (!disposed) message('Google 登录未完成，请刷新重试或使用邮箱登录。', true);
    } finally {
      if (!disposed) { pending = false; setBusy(false); show(); }
    }
  }
  function load() {
    show();
    if (disposed || ready || script || !terms.checked) return;
    script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onerror = fail;
    timer = window.setTimeout(fail,15000);
    script.onload = async () => {
      try {
        const google = (window as Window & {google?: {accounts: {id: GoogleIdentity}}}).google;
        const nonce = hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
        if (disposed || !script) return;
        if (!google) { fail(); return; }
        google.accounts.id.initialize({ client_id: button.dataset.googleClient!, nonce, auto_select: false, callback: complete });
        container.hidden = false;
        google.accounts.id.renderButton(container, {
          type:'standard', theme:'outline', size:'large', text:'signin_with', locale:'zh_CN',
          width:Math.min(400,button.offsetWidth),
        });
        clearTimeout(timer);
        ready = true;
        show();
      } catch { fail(); }
    };
    document.head.append(script);
  }
  function start() { if (terms.reportValidity()) load(); }
  button.addEventListener('click', start);
  terms.addEventListener('change', load);
  const observer = new MutationObserver(show);
  observer.observe(button, { attributes:true, attributeFilter:['disabled'] });
  load();
  return () => {
    disposed = true;
    observer.disconnect();
    clearTimeout(timer);
    script?.remove();
    button.removeEventListener('click',start);
    terms.removeEventListener('change',load);
  };
}

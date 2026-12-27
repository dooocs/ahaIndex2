import { communityClient } from '../lib/community-client';
import { googleLogin } from './google-login';
import { community } from '../lib/community-config';
import { OAUTH_PROVIDERS, oauthRequest, usesGoogleIdentity } from '../lib/community-oauth';
import { communityRpc } from '../lib/community-api';
import { emailCodeError, friendlyError, loginRetrySeconds, postRetrySeconds, safeReturnPath, STATUS_LABELS, validatePost, type MeetPost } from '../lib/community-model';
import { photoEditor, photoViewer } from './community-photos';

type Turnstile = { render: (element: HTMLElement, options: Record<string, unknown>) => string; reset: (id: string) => void; remove: (id: string) => void };
let cleanup = () => {};
let activeRoot: Element | null = null;

async function init() {
  const client = communityClient;
  const root = document.querySelector<HTMLElement>('[data-community]');
  if (!root || root === activeRoot || !client) return;
  cleanup();
  activeRoot = root;
  const view = root.querySelector<HTMLElement>('[data-view]')?.dataset.view;
  if (!view) return;
  let disposed = false;
  let signingOut = false;
  let redirectingToLogin = false;
  const disposers: (() => void)[] = [];
  cleanup = () => { disposed = true; disposers.forEach(fn => fn()); activeRoot = null; };
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const message = (text: string, error = false) => {
    if (disposed) return;
    const target = $('#community-message');
    target.textContent = text;
    target.dataset.error = String(error);
  };
  const login = () => {
    if (disposed || redirectingToLogin) return;
    redirectingToLogin = true;
    location.assign(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
  };
  const rpc = communityRpc;
  const busy = async (button: HTMLButtonElement, action: () => Promise<void>) => {
    if (button.disabled) return;
    button.disabled = true;
    try { await action(); } catch (error) { message(friendlyError(error), true); }
    finally { if (!disposed) button.disabled = false; }
  };
  const requireUser = async () => {
    const { data: { user }, error } = await client.auth.getUser();
    if (error) {
      if (error.name !== 'AuthSessionMissingError' && error.status !== 401 && error.status !== 403) throw error;
      await client.auth.signOut({ scope: 'local' });
      login();
      return null;
    }
    if (!user) { login(); return null; }
    return user;
  };
  const { data: listener } = client.auth.onAuthStateChange(event => {
    if (event !== 'SIGNED_OUT') return;
    if (!signingOut && (view === 'editor' || view === 'account')) login();
  });
  disposers.push(() => listener.subscription.unsubscribe());
  const photos = photoViewer(root, view === 'account' ? 'account' : 'public');
  disposers.push(() => photos.dispose());

  function node(tag: string, text: string, className = '') {
    const element = document.createElement(tag);
    element.textContent = text;
    element.className = className;
    return element;
  }
  function card(post: MeetPost) {
    const element = node('article', '', 'meet-card');
    const photo = document.createElement('a');
    photo.className = 'post-photo';
    photo.href = `/meet/post?id=${post.id}`;
    photo.dataset.astroReload = '';
    photo.dataset.postPhoto = String(post.id);
    photo.textContent = [...post.city][0] || [...post.nickname][0];
    photo.setAttribute('aria-label', `${post.nickname}的社区帖`);
    const content = node('div', '', 'meet-card-main');
    const meta = node('p', '', 'post-meta');
    meta.append(node('span', String(post.id).padStart(3, '0'), 'post-number'), document.createTextNode(`${post.city} · ${post.age} 岁 · ${post.gender}${post.occupation ? ` · ${post.occupation}` : ''}`));
    content.append(meta);
    const title = node('h2', '');
    const link = document.createElement('a');
    link.href = `/meet/post?id=${post.id}`;
    link.dataset.astroReload = '';
    link.textContent = post.title;
    title.append(link);
    const footer = node('div', '', 'post-footer');
    footer.append(node('span', post.nickname), node('time', new Date(post.created_at).toLocaleDateString('zh-CN')));
    content.append(title, node('p', post.about, 'post-excerpt'), footer);
    element.append(photo, content);
    return element;
  }

  try {
    if (view === 'callback') {
      const query = new URLSearchParams(location.search);
      const next = safeReturnPath(query.get('next'));
      const retry = $<HTMLAnchorElement>('#retry-login');
      retry.href = `/login?next=${encodeURIComponent(next)}`;
      const callbackParams = new URLSearchParams(location.hash.slice(1));
      const cancelled = [callbackParams, query].some(params =>
        params.get('error') === 'access_denied' && params.get('error_code') !== 'otp_expired');
      const { error } = await client.auth.initialize();
      // Remove auth fragments and error details before leaving the callback.
      history.replaceState(null, '', location.pathname);
      if (cancelled) { message('授权未完成，请返回登录后重试。', true); return; }
      if (error) throw error;
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError || !user?.email_confirmed_at) throw { code: 'otp_expired' };
      location.replace(next);
      return;
    }
    if (view === 'login') {
      const { data } = await client.auth.getSession();
      const next = safeReturnPath(new URLSearchParams(location.search).get('next'));
      if (data.session) { location.replace(next); return; }
      const emailForm = $<HTMLFormElement>('#email-form');
      const emailInput = emailForm.querySelector<HTMLInputElement>('[name=email]')!;
      const submit = emailForm.querySelector<HTMLButtonElement>('button[type=submit]')!;
      const sent = $('#email-sent');
      const codeForm = $<HTMLFormElement>('#code-form');
      const codeInput = $<HTMLInputElement>('#email-code');
      const verify = codeForm.querySelector<HTMLButtonElement>('button[type=submit]')!;
      const resend = $<HTMLButtonElement>('#resend-code');
      const changeEmail = $<HTMLButtonElement>('#change-email');
      const terms = $<HTMLInputElement>('#login-terms');
      const redirect = new URL('/auth/callback', location.origin);
      redirect.searchParams.set('next', next);
      const oauthButtons = root.querySelectorAll<HTMLButtonElement>('.auth-provider');
      let authorizing = false;
      for (const { id, name } of OAUTH_PROVIDERS) {
        const button = root.querySelector<HTMLButtonElement>(`#${id}-login`);
        if (!button || button.dataset.googleClient) continue;
        button.addEventListener('click', async () => {
          if (disposed || authorizing || sendingCode || verifyingCode || verified || !terms.reportValidity()) return;
          authorizing = true;
          updateCountdown();
          message(`正在前往 ${name}…`);
          try {
            const { error } = await client.auth.signInWithOAuth(oauthRequest(id, redirect.href));
            if (error) throw error;
          } catch {
            if (disposed) return;
            authorizing = false;
            updateCountdown();
            message(`暂时无法打开 ${name} 登录，请重试或使用其他方式。`, true);
          }
        });
      }
      const cooldownKey = 'amazingindex-community-login-retry-at';
      let email = '';
      let resendAt = 0;
      let sendingCode = false;
      let verifyingCode = false;
      let verified = false;
      let verifyAt = 0;
      let captchaToken = '';
      let widget = '';
      const captcha = root.querySelector<HTMLElement>('#community-captcha');
      const turnstile = () => (window as Window & { turnstile?: Turnstile }).turnstile;
      async function loadCaptcha(captcha: HTMLElement) {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        const loaded = new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error('captcha_timeout')), 15000);
          script.onload = () => { clearTimeout(timer); resolve(); };
          script.onerror = () => { clearTimeout(timer); reject(new Error('captcha_unavailable')); };
        });
        document.head.append(script);
        disposers.push(() => script.remove());
        await loaded;
        if (disposed) return;
        widget = turnstile()!.render(captcha, {
          sitekey: captcha.dataset.sitekey,
          callback: (token: string) => { captchaToken = token; },
          'expired-callback': () => { captchaToken = ''; },
          'error-callback': () => { captchaToken = ''; message('安全验证暂不可用，请刷新重试。', true); },
        });
        disposers.push(() => turnstile()?.remove(widget));
      }
      if (captcha) {
        const emailLogin = $<HTMLDetailsElement>('#email-login');
        const onOpen = () => {
          if (!emailLogin.open) return;
          emailLogin.removeEventListener('toggle', onOpen);
          void loadCaptcha(captcha).catch(() => message('安全验证暂不可用，请刷新重试。', true));
        };
        emailLogin.addEventListener('toggle', onOpen);
        disposers.push(() => emailLogin.removeEventListener('toggle', onOpen));
        onOpen();
      }
      const updateCountdown = () => {
        if (disposed) return;
        // Share only a deadline, never the email address, across reloads and tabs.
        try {
          const saved = Number(localStorage.getItem(cooldownKey));
          if (Number.isFinite(saved) && saved <= Date.now() + 3600000) resendAt = Math.max(resendAt, saved);
        } catch { /* In-memory cooldown still works when storage is unavailable. */ }
        const seconds = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
        const busy = authorizing || sendingCode || verifyingCode || verified;
        oauthButtons.forEach(button => { button.disabled = busy; });
        const verifySeconds = Math.max(0, Math.ceil((verifyAt - Date.now()) / 1000));
        submit.disabled = busy || seconds > 0;
        resend.disabled = busy || seconds > 0;
        verify.disabled = busy || verifySeconds > 0;
        emailInput.readOnly = busy;
        codeInput.readOnly = busy;
        changeEmail.disabled = busy;
        submit.textContent = sendingCode ? '正在发送…' : seconds ? `${seconds} 秒后可发送` : '发送验证码';
        resend.textContent = sendingCode ? '正在发送…' : seconds ? `${seconds} 秒后重发` : '重新发送验证码';
        verify.textContent = verified ? '登录成功…' : verifyingCode ? '正在验证…' : verifySeconds ? `${verifySeconds} 秒后可验证` : '登录';
      };
      const cooldown = (seconds: number) => {
        resendAt = Math.max(resendAt, Date.now() + seconds * 1000);
        try { localStorage.setItem(cooldownKey, String(resendAt)); } catch { /* Keep the in-memory deadline. */ }
      };
      const timer = window.setInterval(updateCountdown, 1000);
      const onStorage = (event: StorageEvent) => { if (event.key === cooldownKey) updateCountdown(); };
      window.addEventListener('storage', onStorage);
      disposers.push(() => { clearInterval(timer); window.removeEventListener('storage', onStorage); });
      updateCountdown();
      const googleButton = root.querySelector<HTMLButtonElement>('#google-login[data-google-client]');
      if (googleButton) {
        disposers.push(googleLogin(client, googleButton, terms, next, message, busy => {
          authorizing = busy;
          updateCountdown();
        }));
      }
      if (resendAt > Date.now()) message('请等待倒计时结束后再发送；如已收到邮件，请使用最新一封中的验证码。');
      async function sendCode() {
        if (authorizing || sendingCode || verifyingCode || verified || disposed || !terms.reportValidity()) return;
        updateCountdown();
        if (Date.now() < resendAt) { message('请稍后再发送验证码。', true); return; }
        if (captcha && !captchaToken) { message('请先完成安全验证。', true); return; }
        sendingCode = true;
        updateCountdown();
        message('正在发送验证码…');
        try {
          const { error } = await client!.auth.signInWithOtp({ email, options: {
            shouldCreateUser: true, emailRedirectTo: redirect.href, captchaToken: captchaToken || undefined,
          } });
          if (error) throw error;
          cooldown(60);
          if (disposed) return;
          emailForm.hidden = true;
          sent.hidden = false;
          if (captcha) sent.prepend(captcha);
          $('#email-recipient').textContent = `请查收 ${email} 的验证码邮件`;
          codeInput.value = '';
          codeInput.removeAttribute('aria-invalid');
          message('验证码发送请求已提交，请查收邮件。');
        } catch (error) {
          const seconds = loginRetrySeconds(error);
          if (seconds) cooldown(seconds);
          message(friendlyError(error), true);
        } finally {
          sendingCode = false;
          if (captcha && !disposed) { captchaToken = ''; turnstile()?.reset(widget); }
          updateCountdown();
          if (!disposed && !sent.hidden) codeInput.focus();
        }
      }
      codeInput.addEventListener('input', () => { codeInput.removeAttribute('aria-invalid'); });
      codeInput.addEventListener('paste', event => {
        const pasted = event.clipboardData?.getData('text').normalize('NFKC').replace(/\s/g, '');
        if (pasted && /^[0-9]{6}$/.test(pasted)) {
          event.preventDefault();
          codeInput.value = pasted;
          codeInput.removeAttribute('aria-invalid');
        }
      });
      codeForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (disposed || authorizing || sendingCode || verifyingCode || verified || sent.hidden) return;
        if (Date.now() < verifyAt || !codeForm.reportValidity()) return;
        verifyingCode = true;
        updateCountdown();
        message('正在验证验证码…');
        try {
          const { data, error } = await client!.auth.verifyOtp({ email, token: codeInput.value.trim(), type: 'email' });
          if (disposed) return;
          if (error) throw error;
          if (!data.session || !data.user?.email_confirmed_at) throw { code: 'otp_expired' };
          verified = true;
          codeInput.value = '';
          message('登录成功，正在返回…');
          location.replace(next);
        } catch (error) {
          if (disposed) return;
          const seconds = loginRetrySeconds(error);
          if (seconds) verifyAt = Date.now() + seconds * 1000;
          codeInput.setAttribute('aria-invalid', 'true');
          message(emailCodeError(error), true);
        } finally {
          verifyingCode = false;
          updateCountdown();
          if (!disposed && !verified) codeInput.focus();
        }
      });
      emailForm.addEventListener('submit', event => {
        event.preventDefault();
        if (!emailForm.reportValidity()) return;
        email = String(new FormData(emailForm).get('email')).trim();
        void sendCode();
      });
      resend.addEventListener('click', () => { void sendCode(); });
      changeEmail.addEventListener('click', () => {
        if (authorizing || sendingCode || verifyingCode || verified) return;
        sent.hidden = true; emailForm.hidden = false;
        codeInput.value = '';
        codeInput.removeAttribute('aria-invalid');
        if (captcha) emailForm.append(captcha);
        message('');
        emailInput.focus();
      });
    }

    if (view === 'list') {
      const list = $('#post-list');
      const more = $<HTMLButtonElement>('#load-more');
      let cursor: number | null = null;
      let generation = 0;
      async function load(reset: boolean) {
        const request = reset ? ++generation : generation;
        if (reset) { cursor = null; list.replaceChildren(); }
        more.hidden = true;
        message('正在加载帖子…');
        try {
          const posts: MeetPost[] = await rpc('list_meet_posts', { p_before: cursor, p_limit: 20 });
          if (request !== generation || disposed) return;
          posts.forEach(post => list.append(card(post)));
          void photos.load(posts.map(post => post.id)).catch(() => {});
          cursor = posts.at(-1)?.id ?? cursor;
          more.hidden = posts.length < 20;
          more.textContent = '加载更多';
          message(list.childElementCount ? '' : '还没有社区帖，来写下第一份自我介绍吧。');
        } catch (error) {
          if (request === generation) { message(friendlyError(error), true); more.hidden = false; more.textContent = '重试'; }
        }
      }
      more.addEventListener('click', () => { void busy(more, () => load(false)); });
      await load(true);
      void rpc('meet_post_count').then(count => { if (!disposed) $('#post-total').textContent = String(count); }).catch(() => { if (!disposed) $('#post-total').textContent = '暂无数据'; });
    }

    if (view === 'editor') {
      const user = await requireUser();
      if (!user || disposed) return;
      const form = $<HTMLFormElement>('#post-form');
      const editor = await photoEditor($('#photo-editor'), form);
      if (disposed) { editor.dispose(); return; }
      disposers.push(() => editor.dispose());
      const { data: post, error } = await client.from('meet_posts').select('*').eq('owner_id', user.id).maybeSingle();
      if (error) throw error;
      if (post) {
        const { data: contact, error: contactError } = await client.from('meet_contacts').select('contact,share_contact').eq('owner_id', user.id).maybeSingle();
        if (contactError) throw contactError;
        const fields = { ...post, contact: contact?.contact || '', share_contact: contact?.share_contact || false };
        for (const [name, value] of Object.entries(fields)) {
          const input = form.elements.namedItem(name);
          if (input instanceof HTMLInputElement && input.type === 'checkbox') input.checked = Boolean(value);
          else if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement) input.value = String(value ?? '');
        }
      }
      message(post ? '提交修改后，帖子将重新进入审核。' : '');
      const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
      const cooldownNote = $('#post-cooldown');
      let retryAt = post?.updated_at ? Date.parse(post.updated_at) + 60000 : 0;
      let submitting = false;
      let rateLimited = false;
      const updateSubmit = () => {
        if (disposed) return;
        const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)) || 0;
        editor.setSubmitLocked(submitting || seconds > 0);
        submit.textContent = submitting ? '正在提交…' : seconds ? `${seconds} 秒后可提交` : '提交审核';
        cooldownNote.hidden = seconds === 0;
        cooldownNote.textContent = seconds ? `刚刚保存过帖子，${seconds} 秒后可再次提交。可以继续编辑，等待不会清空当前修改。` : '';
        if (!seconds && rateLimited) { rateLimited = false; message('现在可以再次提交，当前修改仍保留在页面中。'); }
      };
      const timer = window.setInterval(updateSubmit, 1000);
      disposers.push(() => clearInterval(timer));
      updateSubmit();
      form.hidden = false;
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (submitting || Date.now() < retryAt || !form.reportValidity()) return;
        void (async () => {
          const data = new FormData(form);
          let values;
          try { values = validatePost({ ...Object.fromEntries(data), consent: data.has('consent'), share_contact: data.has('share_contact') }); }
          catch (error) { message((error as Error).message, true); return; }
          let ids: string[];
          try { ids = editor.ids(); } catch (error) { message((error as Error).message, true); return; }
          submitting = true;
          updateSubmit();
          try {
            await rpc('submit_meet_post', { ...values, p_photo_ids: ids, p_public_photos: true });
            location.assign('/account?submitted=1');
          } catch (error) {
            const seconds = postRetrySeconds(error);
            if (seconds) { retryAt = Date.now() + seconds * 1000; rateLimited = true; }
            message(friendlyError(error), true);
          } finally { submitting = false; updateSubmit(); }
        })();
      });
    }

    if (view === 'account') {
      const user = await requireUser();
      if (!user || disposed) return;
      $('#account-email').textContent = user.email || '';
      const verification = $('#account-verification');
      verification.textContent = user.email_confirmed_at ? '已验证' : '未验证';
      verification.dataset.verified = String(Boolean(user.email_confirmed_at));
      const providers = new Set([
        ...(user.identities ?? []).map(identity => identity.provider),
        ...(user.app_metadata.providers ?? []),
        user.app_metadata.provider,
      ]);
      const showMethods = () => {
        const methods: string[] = OAUTH_PROVIDERS.filter(({ id }) => providers.has(id)).map(({ name }) => name);
        if (providers.has('email')) methods.push('邮箱验证码');
        if (methods.length) {
          $('#account-providers').textContent = methods.join('、');
          $('#account-providers-row').hidden = false;
        }
      };
      showMethods();
      if (community && usesGoogleIdentity(community.url) && !providers.has('google')) {
        void client.rpc('google_login_linked').then(({ data }) => {
          if (data === true && !disposed) { providers.add('google'); showMethods(); }
        });
      }
      const createdAt = new Date(user.created_at);
      if (Number.isFinite(createdAt.getTime())) {
        const created = $<HTMLTimeElement>('#account-created');
        created.dateTime = createdAt.toISOString();
        created.textContent = createdAt.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
        $('#account-created-row').hidden = false;
      }
      $('#account-content').hidden = false;
      message('');
      const signout = $<HTMLButtonElement>('#sign-out');
      signout.hidden = false;
      signout.addEventListener('click', () => { void busy(signout, async () => {
        signingOut = true;
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error) { signingOut = false; throw error; }
        location.assign('/');
      }); });
      const meet = $<HTMLDetailsElement>('#account-meet');
      const retryPost = $<HTMLButtonElement>('#retry-my-post');
      const postMessage = $('#my-post-message');
      let postLoaded = false;
      let postLoading = false;
      async function loadMyPost() {
        if (disposed || postLoaded || postLoading) return;
        postLoading = true;
        retryPost.hidden = true;
        postMessage.textContent = '正在加载社区帖…';
        postMessage.dataset.error = 'false';
        try {
          const { data: post, error } = await client!.from('meet_posts').select('*').eq('owner_id', user!.id).maybeSingle();
          if (disposed) return;
          if (error) throw error;
          $('#my-post').replaceChildren();
          if (!post) {
            postMessage.textContent = '你还没有发布社区帖。';
            const link = document.createElement('a'); link.href = '/meet/new'; link.dataset.astroReload = ''; link.className = 'community-button secondary'; link.textContent = '发布帖子';
            $('#my-post').append(link);
          } else {
            const expired = post.status === 'published' && new Date(post.expires_at).getTime() <= Date.now();
            postMessage.textContent = expired ? '帖子已到期，可编辑后重新提交。' : STATUS_LABELS[post.status as keyof typeof STATUS_LABELS];
            $('#my-post').append(card(post));
            if (post.review_reason) $('#my-post').append(node('p', `审核反馈：${post.review_reason}`, 'community-note'));
            void photos.load([post.id]).catch(() => {});
            $('#my-post-actions').hidden = false;
            const withdraw = $<HTMLButtonElement>('#withdraw-post');
            withdraw.hidden = post.status === 'withdrawn';
            withdraw.addEventListener('click', () => {
              if (!window.confirm('确认撤回这条社区帖？撤回后其他用户将无法查看。')) return;
              void busy(withdraw, async () => { await rpc('withdraw_meet_post'); location.assign('/account?section=meet'); });
            });
          }
          postLoaded = true;
        } catch (error) {
          if (disposed) return;
          postMessage.textContent = friendlyError(error);
          postMessage.dataset.error = 'true';
          retryPost.hidden = false;
        } finally { postLoading = false; }
      }
      const onMeetToggle = () => { if (meet.open) void loadMyPost(); };
      meet.addEventListener('toggle', onMeetToggle);
      retryPost.addEventListener('click', () => { void loadMyPost(); });
      disposers.push(() => meet.removeEventListener('toggle', onMeetToggle));
      const params = new URLSearchParams(location.search);
      if (params.get('section') === 'meet' || params.get('submitted') === '1') {
        meet.open = true;
        void loadMyPost();
      }
    }

    if (view === 'detail') {
      const setRobotsMeta = (content: string | null) => {
        let tag = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
        if (!content) {
          tag?.remove();
          return;
        }
        if (!tag) {
          tag = document.createElement('meta');
          tag.name = 'robots';
          document.head.append(tag);
        }
        tag.content = content;
      };
      const setMetaContent = (selector: string, content: string) => {
        const tag = document.head.querySelector<HTMLMetaElement>(selector);
        if (tag && content) tag.content = content;
      };
      const rawId = new URLSearchParams(location.search).get('id') || '';
      if (!/^[1-9][0-9]*$/.test(rawId) || !Number.isSafeInteger(Number(rawId))) {
        setRobotsMeta('noindex');
        message('帖子不存在。');
        return;
      }
      let posts: MeetPost[];
      try {
        posts = await rpc('get_meet_post', { p_id: Number(rawId) });
      } catch (error) {
        setRobotsMeta('noindex');
        throw error;
      }
      if (disposed) return;
      const post = posts[0];
      if (!post) {
        setRobotsMeta('noindex');
        message('帖子不存在、已撤回或已到期。');
        return;
      }
      setRobotsMeta(null);
      const postCanonical = `https://www.amazingindex.com/meet/post?id=${post.id}`;
      const postPageTitle = `${post.title} · 社区广场 | 向上研究所`;
      const postSummary = `${post.city} · ${post.age} 岁 · ${post.gender}${post.occupation ? ` · ${post.occupation}` : ''} — ${post.about.replace(/\s+/g, ' ').trim().slice(0, 110)}`;
      document.title = postPageTitle;
      const canonicalLink = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (canonicalLink) canonicalLink.href = postCanonical;
      setMetaContent('meta[name="description"]', postSummary);
      setMetaContent('meta[property="og:title"]', postPageTitle);
      setMetaContent('meta[name="twitter:title"]', postPageTitle);
      setMetaContent('meta[property="og:description"]', postSummary);
      setMetaContent('meta[name="twitter:description"]', postSummary);
      setMetaContent('meta[property="og:url"]', postCanonical);
      let ldScript = document.head.querySelector<HTMLScriptElement>('#meet-post-jsonld');
      if (!ldScript) {
        ldScript = document.createElement('script');
        ldScript.id = 'meet-post-jsonld';
        ldScript.type = 'application/ld+json';
        document.head.append(ldScript);
      }
      ldScript.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'DiscussionForumPosting',
        headline: post.title,
        text: post.about,
        url: postCanonical,
        datePublished: post.created_at,
        ...(post.expires_at ? { expires: post.expires_at } : {}),
        inLanguage: 'zh-CN',
        author: { '@type': 'Person', name: post.nickname },
        isPartOf: { '@type': 'CollectionPage', name: '社区广场', url: 'https://www.amazingindex.com/meet' },
      });
      disposers.push(() => ldScript?.remove());
      message('');
      const detail = $('#post-detail');
      const facts = node('dl', '', 'post-facts');
      for (const [label, value] of [['坐标', post.city], ['年龄', `${post.age} 岁`], ['性别', post.gender], ['职业', post.occupation]]) {
        if (!value) continue;
        const fact = node('div', ''); fact.append(node('dt', label), node('dd', value)); facts.append(fact);
      }
      const heading = (text: string, label: string) => { const h2 = node('h2', text); h2.append(node('small', label)); return h2; };
      const meta = node('p', '', 'post-meta');
      meta.append(node('span', `NO. ${String(post.id).padStart(3, '0')}`, 'post-number'), document.createTextNode(`发布 ${new Date(post.created_at).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })}`));
      detail.append(meta, node('h1', post.title), facts, heading('关于我', 'ABOUT'), node('p', post.about, 'post-body'));
      $('#post-author').textContent = post.nickname;
      $('#post-avatar').textContent = [...post.nickname][0] || '';
      $('#poster-section').hidden = false;
      void photos.load([post.id], true).catch(() => { if (!disposed) $('#post-photos').textContent = '照片暂不可用，请刷新重试。'; });
      if (post.looking_for) detail.append(heading('希望认识的你', 'WANTED'), node('p', post.looking_for, 'post-body'));
      if (post.contact) {
        const contact = post.contact;
        $('#post-contact').textContent = contact;
        $('#contact-section').hidden = false;
        const copy = $<HTMLButtonElement>('#copy-contact');
        if (!navigator.clipboard) copy.hidden = true;
        copy.addEventListener('click', () => {
          void navigator.clipboard.writeText(contact).then(() => { copy.textContent = '已复制'; }, () => { copy.textContent = '复制失败'; });
          window.setTimeout(() => { if (!disposed) copy.textContent = '复制'; }, 2000);
        });
      }
      const report = $('#report-post');
      report.hidden = false;
      report.querySelector('a')!.href = `mailto:hi@amazingindex.com?subject=${encodeURIComponent(`社区帖举报 #${post.id}`)}`;
      // Published data is never saved locally; recheck after returning to a backgrounded tab.
      const visibility = () => { if (document.visibilityState === 'visible') location.reload(); };
      document.addEventListener('visibilitychange', visibility);
      disposers.push(() => document.removeEventListener('visibilitychange', visibility));
    }
  } catch (error) { message(friendlyError(error), true); }
}
document.addEventListener('astro:page-load', () => { void init(); });
document.addEventListener('astro:before-swap', () => cleanup());
window.addEventListener('pageshow', event => { if (event.persisted && document.querySelector('[data-community]')) location.reload(); });
void init();

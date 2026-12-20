import { bindLightboxLinks } from './lightbox';

// Photos: [data-lightbox] links open in the shared viewer, one group per post.
bindLightboxLinks();

const hintTimers = new WeakMap<HTMLElement, number>();

function showXLinkHint(post: HTMLElement, text: string) {
  let hint = post.querySelector<HTMLElement>('.feed-xlink-hint');
  if (!hint) {
    hint = document.createElement('p');
    hint.className = 'feed-xlink-hint';
    hint.setAttribute('role', 'status');
    hint.setAttribute('aria-live', 'polite');
    (post.querySelector('.feed-post-body') ?? post).append(hint);
  }
  hint.textContent = text;
  const previous = hintTimers.get(post);
  if (previous !== undefined) window.clearTimeout(previous);
  hintTimers.set(post, window.setTimeout(() => {
    hint?.remove();
    hintTimers.delete(post);
  }, 2600));
}

// 查看原文 dialog, GIF tap-to-toggle, and X-link copy/notice feedback.
document.addEventListener('click', (event) => {
  const target = event.target as HTMLElement | null;
  const opener = target?.closest<HTMLElement>('[data-feed-original]');
  if (opener) {
    const dialog = document.getElementById(opener.dataset.feedOriginal ?? '');
    if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
    return;
  }
  if (target instanceof HTMLDialogElement && target.classList.contains('feed-dialog')) {
    target.close();
    return;
  }

  const gifVideo = target?.closest<HTMLVideoElement>('.feed-video.is-gif video');
  if (gifVideo) {
    const box = gifVideo.closest<HTMLElement>('.feed-video');
    const tag = box?.querySelector<HTMLElement>('.feed-video-tag');
    if (gifVideo.paused) {
      void gifVideo.play().catch(() => {});
      box?.classList.remove('is-paused');
      if (tag) tag.textContent = 'GIF';
    } else {
      gifVideo.pause();
      box?.classList.add('is-paused');
      if (tag) tag.textContent = 'GIF · 已暂停';
    }
    return;
  }

  const xlink = target?.closest<HTMLElement>('.feed-xlink');
  if (xlink && (window.getSelection()?.isCollapsed ?? true)) {
    const post = xlink.closest<HTMLElement>('.feed-post') ?? xlink.parentElement;
    if (!post) return;
    const label = xlink.textContent?.trim() ?? '';
    if (label && !label.endsWith('…') && navigator.clipboard?.writeText) {
      const fullUrl = /^https?:\/\//i.test(label) ? label : `https://${label}`;
      void navigator.clipboard.writeText(fullUrl).then(
        () => showXLinkHint(post, '已复制链接（本站不直接跳转 X）'),
        () => showXLinkHint(post, '本站不直接跳转 X 原站链接'),
      );
    } else {
      showXLinkHint(post, '本站不直接跳转 X 原站链接');
    }
  }
});

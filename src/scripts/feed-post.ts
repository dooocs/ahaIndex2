import { bindLightboxLinks } from './lightbox';

// Photos: [data-lightbox] links open in the shared viewer, one group per post.
bindLightboxLinks();

// 查看原文: open the post's dialog. Esc and × close it (native <dialog>), so does a click on the backdrop.
document.addEventListener('click', (event) => {
  const target = event.target as HTMLElement | null;
  const opener = target?.closest<HTMLElement>('[data-feed-original]');
  if (opener) {
    const dialog = document.getElementById(opener.dataset.feedOriginal ?? '');
    if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
    return;
  }
  if (target instanceof HTMLDialogElement && target.classList.contains('feed-dialog')) target.close();
});

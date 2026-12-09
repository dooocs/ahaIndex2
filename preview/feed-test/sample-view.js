(() => {
  if (location.hash === '#daily-break-preview') {
    location.replace('/feed-test/tea/' + location.search + location.hash);
    return;
  }
  function bind() {
    const link = document.querySelector('[data-sample-toggle]');
    if (!link || link.dataset.bound) return;
    link.dataset.bound = 'true';
    const group = document.querySelector('.feed-overview');
    const toggle = group?.querySelector('[data-feed-type="fitness"]');
    const showSamplesLabel = link.textContent;
    const updateLink = () => {
      const active = toggle?.getAttribute('aria-pressed') === 'true';
      link.href = active ? '/feed-test/' : '/feed-test/?sample=fitness';
      link.textContent = active ? '看全部动态' : showSamplesLabel;
    };
    if (toggle) {
      if (new URL(location.href).searchParams.get('sample') === 'fitness') toggle.click();
      new MutationObserver(updateLink).observe(toggle, {attributes:true, attributeFilter:['aria-pressed']});
      updateLink();
    } else if (new URL(location.href).searchParams.get('sample') === 'fitness') {
      for (const post of document.querySelectorAll('.feed-stream .feed-post')) post.hidden = !post.hasAttribute('data-creator-sample');
      link.href = '/feed-test/';
      link.textContent = '看全部动态';
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, {once:true});
  else bind();
})();

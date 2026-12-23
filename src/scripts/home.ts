const root = document.querySelector<HTMLElement>('[data-home-cases]');
if (root) {
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-home-topic]');
  const rows = root.querySelectorAll<HTMLElement>('[data-case-topics]');
  const status = root.querySelector<HTMLElement>('[data-home-count]');
  const filterBadge = root.querySelector<HTMLElement>('[data-home-filter-badge]');
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-home-filter-reset]');

  const applyTopic = (topic: string) => {
    let visible = 0;
    rows.forEach((row) => {
      const list = (row.dataset.caseTopics || '').split('|').filter(Boolean);
      const match = !topic || list.includes(topic);
      row.hidden = !match;
      if (match) visible += 1;
    });
    buttons.forEach((btn) => {
      const active = (btn.dataset.homeTopic || '') === topic;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (filterBadge) {
      filterBadge.hidden = !topic;
      filterBadge.textContent = topic ? `· ${topic}（${visible}）` : '';
    }
    if (resetBtn) {
      resetBtn.hidden = !topic;
    }
    if (status) {
      status.textContent = topic ? `${topic}：展示 ${visible} 个精选案例` : `展示 ${visible} 个最新精选案例`;
    }
  };

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => applyTopic(btn.dataset.homeTopic || ''));
  });
  resetBtn?.addEventListener('click', () => applyTopic(''));
}

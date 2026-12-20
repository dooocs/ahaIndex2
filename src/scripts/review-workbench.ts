import { Ban, Check, RefreshCw, X, createElement } from 'lucide';
import { closeLightbox, openLightbox } from './lightbox';
import {
  REVIEW_STATUS_LABELS,
  explainReviewError,
  validateReviewPhotoUrl,
  type ReviewCounts,
  type ReviewDetail,
  type ReviewListResponse,
  type ReviewStatus,
} from '../lib/community-review';

export interface ReviewWorkbenchElements {
  message: HTMLElement;
  tabs: HTMLButtonElement[];
  refresh: HTMLButtonElement;
  list: HTMLElement;
  more: HTMLButtonElement;
  detail: HTMLElement;
  confirmDialog: HTMLDialogElement;
  confirmMessage: HTMLElement;
}

export interface ReviewWorkbenchOptions {
  baseUrl: string;
  mode: 'owner' | 'link' | (() => 'owner' | 'link');
  request: <T = Record<string, unknown>>(input: Record<string, unknown>) => Promise<T>;
  onCountsChange?: (counts: ReviewCounts) => void;
  onUnauthorized?: (code: string) => void;
  reasonId?: string;
}

function makeNode(tag: string, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function createReviewWorkbench(elements: ReviewWorkbenchElements, options: ReviewWorkbenchOptions) {
  const controller = new AbortController();
  const { signal } = controller;
  const reasonId = options.reasonId || 'review-reason';
  let currentStatus: ReviewStatus = 'pending';
  let cursor: number | null = null;
  let selected: ReviewDetail | null = null;
  let listGeneration = 0;
  let detailGeneration = 0;
  let acting = false;
  let photosReady = false;
  let disposed = false;

  const statusMessage = (text: string, error = false) => {
    if (disposed) return;
    elements.message.textContent = text;
    elements.message.dataset.error = String(error);
  };

  function updateTabLabels(counts: ReviewCounts | null | undefined) {
    if (!counts) return;
    for (const tab of elements.tabs) {
      const status = (tab.dataset.reviewStatus || tab.dataset.status) as ReviewStatus | undefined;
      if (!status || !(status in REVIEW_STATUS_LABELS)) continue;
      const count = counts[status];
      const nodes: (Node | string)[] = [REVIEW_STATUS_LABELS[status]];
      if (typeof count === 'number' && count > 0) {
        nodes.push(makeNode('span', String(count), 'review-tab-count'));
      }
      tab.replaceChildren(...nodes);
    }
    options.onCountsChange?.(counts);
  }

  function syncButtons() {
    for (const button of [...elements.tabs, elements.refresh, elements.more]) {
      button.disabled = acting;
    }
    elements.list.querySelectorAll<HTMLButtonElement>('.review-row').forEach(button => {
      button.disabled = acting;
    });
    elements.detail.querySelectorAll<HTMLButtonElement>('[data-decision]').forEach(button => {
      button.disabled = acting || (button.dataset.decision === 'published' && !photosReady);
    });
  }

  function resetViews(emptyList = true) {
    cursor = null;
    selected = null;
    photosReady = false;
    acting = false;
    listGeneration++;
    detailGeneration++;
    if (emptyList) elements.list.replaceChildren();
    elements.more.hidden = true;
    elements.detail.replaceChildren(makeNode('p', '选择一条帖子', 'empty-state'));
    closeLightbox();
    if (elements.confirmDialog.open) elements.confirmDialog.close('cancel');
    syncButtons();
  }

  function clear() {
    resetViews(true);
    elements.detail.replaceChildren();
  }

  function handleError(error: unknown) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'login_required' || code === 'owner_required' || code === 'review_unauthorized') {
      options.onUnauthorized?.(code);
    }
    const mode = typeof options.mode === 'function' ? options.mode() : options.mode;
    return explainReviewError(error, mode);
  }

  async function loadList(reset = true) {
    const generation = ++listGeneration;
    if (reset) {
      cursor = null;
      selected = null;
      detailGeneration++;
      elements.list.replaceChildren();
      elements.detail.replaceChildren(makeNode('p', '选择一条帖子', 'empty-state'));
    }
    elements.more.hidden = true;
    statusMessage('正在加载帖子…');
    try {
      const data = await options.request<ReviewListResponse>({ action: 'list', status: currentStatus, before: cursor });
      if (disposed || generation !== listGeneration) return;
      updateTabLabels(data.counts);
      for (const post of data.posts) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'review-row';
        button.dataset.id = String(post.id);
        button.append(
          makeNode('small', `#${post.id} · ${post.city} · ${post.age} 岁 · ${post.gender}`),
          makeNode('strong', post.title),
          makeNode('small', post.nickname),
        );
        button.addEventListener('click', () => { void loadDetail(post.id); });
        elements.list.append(button);
      }
      cursor = data.posts.at(-1)?.id ?? cursor;
      elements.more.hidden = !data.more;
      statusMessage(data.posts.length || !reset ? '' : '当前没有此状态的帖子。');
      if (reset && data.posts.length) await loadDetail(data.posts[0].id);
    } catch (error) {
      if (!disposed && generation === listGeneration) statusMessage(handleError(error), true);
    }
  }

  async function loadDetail(id: number) {
    const generation = ++detailGeneration;
    selected = null;
    photosReady = false;
    statusMessage('');
    elements.detail.replaceChildren(makeNode('p', '正在加载资料与照片…', 'empty-state'));
    elements.list.querySelectorAll<HTMLElement>('.review-row').forEach(row => {
      row.setAttribute('aria-current', String(row.dataset.id === String(id)));
    });
    try {
      const data = await options.request<ReviewDetail>({ action: 'detail', id });
      if (disposed || generation !== detailGeneration) return;
      selected = data;
      renderDetail(data);
    } catch (error) {
      if (disposed || generation !== detailGeneration) return;
      const text = handleError(error);
      statusMessage(text, true);
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'action-button';
      retry.append(createElement(RefreshCw, { width: 16, height: 16, 'aria-hidden': 'true' }), document.createTextNode('重试'));
      retry.addEventListener('click', () => { void loadDetail(id); });
      elements.detail.replaceChildren(makeNode('p', text, 'empty-state'), retry);
    }
  }

  function renderDetail(data: ReviewDetail) {
    const { post } = data;
    const target = elements.detail;
    target.replaceChildren();

    const heading = makeNode('div', '', 'detail-heading');
    heading.append(makeNode('h2', post.title), makeNode('span', REVIEW_STATUS_LABELS[post.status] || post.status, 'status'));
    target.append(heading);

    const facts = makeNode('dl', '', 'review-facts');
    for (const [label, value] of [
      ['编号', String(post.id)],
      ['昵称', post.nickname],
      ['城市', post.city],
      ['年龄 / 性别', `${post.age} 岁 / ${post.gender}`],
    ]) {
      const row = document.createElement('div');
      row.append(makeNode('dt', label), makeNode('dd', value));
      facts.append(row);
    }
    target.append(facts);

    const addSection = (title: string, text: string) => {
      const section = makeNode('section', '', 'review-section');
      section.append(makeNode('h3', title), makeNode('div', text || '未填写', 'review-text'));
      target.append(section);
    };

    addSection('职业方向', post.occupation || '');
    addSection('关于我', post.about || '');
    addSection('希望认识的你', post.looking_for || '');
    const contactVisibility = data.contact?.share_contact
      ? (data.contact.public_contact ? '已同意公开展示' : '已同意向登录用户展示')
      : '未同意对外展示';
    addSection(`联系方式 · ${contactVisibility}`, data.contact?.contact || '');

    const photoSection = makeNode('section', '', 'review-section');
    photoSection.append(makeNode('h3', `照片 · ${data.photos.length} 张`));
    const gallery = makeNode('div', '', 'review-photos');
    photoSection.append(gallery);
    target.append(photoSection);

    photosReady = !data.photos.length;
    const loaded = new Set<string>();
    for (const [index, photo] of data.photos.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'photo-button';
      button.setAttribute('aria-label', `查看第 ${index + 1} 张原图`);
      const img = document.createElement('img');
      img.alt = `社区帖照片 ${index + 1}`;
      img.width = 144;
      img.height = 180;
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('load', () => {
        if (selected !== data) return;
        loaded.add(photo.id);
        photosReady = loaded.size === data.photos.length;
        syncButtons();
      });
      img.addEventListener('error', () => {
        if (selected === data) {
          photosReady = false;
          syncButtons();
          statusMessage('照片加载失败，请刷新列表后再审核。', true);
        }
      });
      img.src = validateReviewPhotoUrl(photo.thumb, options.baseUrl);
      button.append(img);
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          const latest = await options.request<ReviewDetail>({ action: 'detail', id: post.id });
          if (disposed || selected !== data) return;
          if (latest.version !== data.version) {
            await loadDetail(post.id);
            throw new Error('post_changed');
          }
          const start = latest.photos.findIndex(p => p.id === photo.id);
          if (start < 0) throw new Error('post_changed');
          openLightbox(
            latest.photos.map((p, i) => ({
              src: validateReviewPhotoUrl(p.url, options.baseUrl),
              alt: `社区帖原图 ${i + 1}`,
            })),
            start,
            { label: '查看原图' },
          );
        } catch (error) {
          statusMessage(handleError(error), true);
        } finally {
          if (!disposed) button.disabled = false;
        }
      });
      gallery.append(button);
    }
    if (!data.photos.length) gallery.append(makeNode('p', '未上传照片', 'review-text'));
    if (post.review_reason) addSection('审核反馈', post.review_reason);
    if (post.reviewed_at) addSection('最近审核时间', new Date(post.reviewed_at).toLocaleString('zh-CN'));

    if (!['pending', 'published'].includes(post.status)) return;

    const actions = makeNode('div', '', 'review-actions');
    const label = makeNode('label', '审核备注（拒绝 / 下架时必填）');
    const reason = document.createElement('textarea');
    reason.id = reasonId;
    reason.maxLength = 500;
    reason.rows = 3;
    label.append(reason);
    actions.append(label);

    const buttons = makeNode('div', '', 'action-buttons');
    actions.append(buttons);
    const decisions: ReviewStatus[] = post.status === 'pending' ? ['published', 'rejected'] : ['withdrawn'];
    for (const status of decisions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.decision = status;
      button.className = `action-button ${status === 'published' ? 'approve' : 'reject'}`;
      button.append(
        createElement(status === 'published' ? Check : status === 'rejected' ? X : Ban, { width: 16, height: 16, 'aria-hidden': 'true' }),
        document.createTextNode(status === 'published' ? '审核通过' : status === 'rejected' ? '拒绝' : '下架'),
      );
      button.addEventListener('click', () => { void decide(data, status, reason.value.trim(), reason); });
      buttons.append(button);
    }
    target.append(actions);
    syncButtons();
  }

  async function decide(data: ReviewDetail, status: ReviewStatus, reason: string, reasonInput: HTMLTextAreaElement) {
    if (acting || selected !== data || (status === 'published' && !photosReady)) return;
    if (status !== 'published' && !reason) {
      statusMessage('请填写拒绝或下架原因。', true);
      reasonInput.focus();
      return;
    }
    acting = true;
    syncButtons();
    try {
      elements.confirmMessage.textContent = `确认${status === 'published' ? '通过并公开展示' : status === 'rejected' ? '拒绝' : '下架'}帖子 #${data.post.id}？`;
      elements.confirmDialog.returnValue = 'cancel';
      const confirmed = new Promise<boolean>(resolve => {
        elements.confirmDialog.addEventListener(
          'close',
          () => resolve(elements.confirmDialog.returnValue === 'confirm'),
          { once: true },
        );
      });
      elements.confirmDialog.showModal();
      if (!await confirmed || disposed || selected !== data) return;
      await options.request({ action: 'review', id: data.post.id, version: data.version, status, reason });
      if (disposed) return;
      await loadList(true);
      statusMessage(`帖子 #${data.post.id}：${REVIEW_STATUS_LABELS[status]}。`);
    } catch (error) {
      if (disposed) return;
      if (error instanceof Error && error.message === 'post_changed') await loadDetail(data.post.id);
      statusMessage(handleError(error), true);
    } finally {
      if (!disposed) {
        acting = false;
        syncButtons();
      }
    }
  }

  for (const button of elements.tabs) {
    button.addEventListener('click', () => {
      const next = (button.dataset.reviewStatus || button.dataset.status) as ReviewStatus | undefined;
      if (!next) return;
      currentStatus = next;
      elements.tabs.forEach(tab => tab.setAttribute('aria-selected', String(tab === button)));
      void loadList(true);
    }, { signal });
  }
  elements.refresh.addEventListener('click', () => { void loadList(true); }, { signal });
  elements.more.addEventListener('click', () => { void loadList(false); }, { signal });

  return {
    loadList,
    clear,
    setStatusMessage: statusMessage,
    setCurrentStatus(status: ReviewStatus) {
      currentStatus = status;
      elements.tabs.forEach(tab => {
        const value = tab.dataset.reviewStatus || tab.dataset.status;
        tab.setAttribute('aria-selected', String(value === status));
      });
    },
    dispose() {
      disposed = true;
      controller.abort();
      clear();
    },
  };
}

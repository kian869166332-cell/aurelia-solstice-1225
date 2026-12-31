import {
  GUESTBOOK_LIMITS,
  countChars,
  formatTickerContent,
  validateGuestMessage,
} from './filters.js';
import {
  GuestbookError,
  createGuestMessage,
  fetchGuestMessages,
  getCooldownRemaining,
  getSavedNickname,
  guestbookConfigured,
  markSubmitted,
  saveNickname,
} from './service.js';

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

function messageFromError(error) {
  if (error instanceof GuestbookError) return error.message;
  return '星语暂时未能送达，请稍后再试。';
}

function createTextItem(text, modifier = '') {
  const item = document.createElement('span');
  item.className = `guestbook__item${modifier ? ` ${modifier}` : ''}`;
  item.textContent = text;
  return item;
}

function createMessageItem(message, duplicate = false, headlineId = '') {
  const item = document.createElement('span');
  item.className = 'guestbook__item';
  if (duplicate) item.classList.add('guestbook__item--dup');
  if (headlineId && message.id === headlineId) item.classList.add('guestbook__item--new');

  const author = document.createElement('b');
  author.textContent = `${message.nickname || '匿名旅人'}：`;
  const body = document.createElement('span');
  body.textContent = formatTickerContent(message.content);
  item.append(author, body);
  return item;
}

export function initGuestbook({ notify } = {}) {
  const root = document.querySelector('#guestbook');
  const viewport = document.querySelector('#guestbookViewport');
  const track = document.querySelector('#guestbookTrack');
  const openButton = document.querySelector('#guestbookOpen');
  const openText = openButton?.querySelector('.guestbook__write-text');
  const modal = document.querySelector('#guestbookModal');
  const dialog = document.querySelector('#guestbookDialog');
  const closeButton = document.querySelector('#guestbookClose');
  const form = document.querySelector('#guestbookForm');
  const nicknameInput = document.querySelector('#guestbookNickname');
  const messageInput = document.querySelector('#guestbookMessage');
  const counter = document.querySelector('#guestbookCounter');
  const status = document.querySelector('#guestbookStatus');
  const websiteTrap = document.querySelector('#guestbookWebsite');
  const submitButton = document.querySelector('#guestbookSubmit');
  const submitLabel = submitButton?.querySelector('.guestbook-form__submit-text');

  if (!root || !viewport || !track || !openButton || !modal || !dialog || !form) {
    return { configured: false, refresh: async () => [], destroy() {} };
  }

  const state = {
    messages: [],
    submitting: false,
    openedAt: 0,
    lastFetchAt: 0,
    headlineId: '',
    lastFocused: null,
    closeTimer: 0,
    pollTimer: 0,
    loading: false,
  };

  function setStatus(message, kind = '') {
    if (!status) return;
    status.textContent = message;
    status.className = `guestbook-form__status${kind ? ` is-${kind}` : ''}`;
  }

  function updateCounter() {
    if (!counter || !messageInput) return;
    const length = countChars(messageInput.value);
    counter.textContent = `${length} / ${GUESTBOOK_LIMITS.content}`;
    counter.classList.toggle('is-near-limit', length >= GUESTBOOK_LIMITS.content - 8);
  }

  function setOpenLabel(text, disabled = false) {
    if (openText) openText.textContent = text;
    openButton.disabled = disabled;
    openButton.setAttribute('aria-disabled', String(disabled));
  }

  function stopTicker() {
    track.classList.remove('is-animating');
    track.style.removeProperty('--ticker-duration');
  }

  function renderEmpty(text) {
    stopTicker();
    track.replaceChildren(createTextItem(text, 'guestbook__item--empty'));
  }

  function rebuildTicker(messages = state.messages, headlineId = state.headlineId) {
    stopTicker();
    track.replaceChildren();

    if (!messages.length) {
      renderEmpty('成为第一位留下星语的人');
      viewport.setAttribute('aria-label', '暂无访客留言');
      return;
    }

    const baseItems = messages.map((message) => createMessageItem(message, false, headlineId));
    track.append(...baseItems);
    viewport.setAttribute('aria-label', `访客留言滚动播放，共 ${messages.length} 条`);

    window.requestAnimationFrame(() => {
      const baseWidth = Math.max(track.scrollWidth, 1);
      const copies = Math.max(1, Math.ceil((viewport.clientWidth + 100) / baseWidth));
      track.replaceChildren();

      for (let copy = 0; copy < copies; copy++) {
        for (const item of baseItems) track.append(item.cloneNode(true));
      }
      for (let copy = 0; copy < copies; copy++) {
        for (const item of baseItems) {
          const duplicate = item.cloneNode(true);
          duplicate.classList.add('guestbook__item--dup');
          track.append(duplicate);
        }
      }

      const halfWidth = Math.max(track.scrollWidth / 2, 1);
      const duration = Math.min(105, Math.max(15, halfWidth / 29));
      track.style.setProperty('--ticker-duration', `${duration.toFixed(2)}s`);
      track.classList.add('is-animating');
    });
  }

  async function loadMessages({ force = false, announce = false } = {}) {
    if (!guestbookConfigured || state.loading) return state.messages;
    const now = Date.now();
    if (!force && now - state.lastFetchAt < 4_000) return state.messages;
    state.loading = true;
    try {
      const messages = await fetchGuestMessages();
      state.messages = messages;
      state.lastFetchAt = Date.now();
      state.headlineId = '';
      setOpenLabel('写一句', false);
      rebuildTicker(messages, '');
      return messages;
    } catch (error) {
      state.lastFetchAt = Date.now();
      if (!state.messages.length) {
        renderEmpty('星语暂时被极光遮住，请稍后再试');
      }
      setOpenLabel('写一句', false);
      if (announce) notify?.(messageFromError(error));
      return state.messages;
    } finally {
      state.loading = false;
    }
  }

  function resetFormForOpen() {
    if (!nicknameInput || !messageInput) return;
    nicknameInput.value = nicknameInput.value || getSavedNickname();
    websiteTrap.value = '';
    updateCounter();
    setStatus('', '');
  }

  function openModal() {
    if (!guestbookConfigured) return;
    window.clearTimeout(state.closeTimer);
    state.lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : openButton;
    state.openedAt = Date.now();
    resetFormForOpen();
    modal.hidden = false;
    window.requestAnimationFrame(() => modal.classList.add('is-open'));
    window.setTimeout(() => {
      if (nicknameInput) nicknameInput.focus();
    }, 80);
  }

  function closeModal() {
    if (modal.hidden) return;
    modal.classList.remove('is-open');
    window.clearTimeout(state.closeTimer);
    state.closeTimer = window.setTimeout(() => {
      modal.hidden = true;
      if (state.lastFocused && typeof state.lastFocused.focus === 'function') state.lastFocused.focus();
    }, 180);
  }

  function setSubmitting(submitting) {
    state.submitting = submitting;
    if (submitButton) {
      submitButton.disabled = submitting;
      submitButton.classList.toggle('is-loading', submitting);
    }
    if (submitLabel) submitLabel.textContent = submitting ? '正在升空…' : '让星语升空';
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (state.submitting) return;

    // Hidden honeypot: pretend success for bots without writing to the shared wall.
    if (websiteTrap?.value.trim()) {
      setSubmitting(true);
      setStatus('星语已升空。', 'success');
      await wait(420);
      setSubmitting(false);
      closeModal();
      return;
    }

    if (Date.now() - state.openedAt < GUESTBOOK_LIMITS.minFillMs) {
      setStatus('请再确认一下留言内容后提交。', 'error');
      return;
    }

    const cooldown = getCooldownRemaining();
    if (cooldown > 0) {
      setStatus(`星语升空得太快了，请 ${Math.ceil(cooldown / 1000)} 秒后再试。`, 'error');
      return;
    }

    const validation = validateGuestMessage({
      nickname: nicknameInput?.value ?? '',
      content: messageInput?.value ?? '',
    });
    if (!validation.ok) {
      setStatus(validation.message, 'error');
      (validation.code === 'empty' ? messageInput : messageInput)?.focus();
      return;
    }

    setSubmitting(true);
    setStatus('正在让星语升空…', 'loading');

    try {
      const created = await createGuestMessage(validation.data);
      state.messages = [created, ...state.messages.filter((item) => item.id !== created.id)].slice(0, GUESTBOOK_LIMITS.messages);
      state.headlineId = created.id;
      rebuildTicker(state.messages, created.id);
      saveNickname(validation.data.nickname);
      markSubmitted();
      if (messageInput) messageInput.value = '';
      updateCounter();
      setStatus('星语已升空，正在加入左上角星轨。', 'success');
      notify?.('星语已发布，正在左上角滚动播放。');
      await wait(620);
      setSubmitting(false);
      closeModal();
    } catch (error) {
      setSubmitting(false);
      setStatus(messageFromError(error), 'error');
    }
  }

  function trapFocus(event) {
    if (event.key !== 'Tab' || modal.hidden) return;
    const focusable = [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled])')]
      .filter((element) => !element.closest('[aria-hidden="true"]'));
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function handleDocumentKeydown(event) {
    if (modal.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
    } else {
      trapFocus(event);
    }
  }

  function handleVisibility() {
    if (document.visibilityState === 'visible') loadMessages();
  }

  function handleFocus() {
    if (!modal.hidden) return;
    loadMessages();
  }

  function handleOnline() {
    loadMessages({ force: true, announce: true });
  }

  openButton.addEventListener('click', openModal);
  closeButton?.addEventListener('click', closeModal);
  modal.addEventListener('click', (event) => {
    if (event.target instanceof HTMLElement && event.target.matches('[data-guestbook-close]')) closeModal();
  });
  messageInput?.addEventListener('input', () => {
    updateCounter();
    if (status?.classList.contains('is-error')) setStatus('', '');
  });
  nicknameInput?.addEventListener('input', () => {
    if (status?.classList.contains('is-error')) setStatus('', '');
  });
  form.addEventListener('submit', handleSubmit);
  document.addEventListener('keydown', handleDocumentKeydown);
  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('focus', handleFocus);
  window.addEventListener('online', handleOnline);

  if (!guestbookConfigured) {
    root.classList.add('is-offline');
    setOpenLabel('未连接', true);
    renderEmpty('留言墙尚未连接云端');
    updateCounter();
    return {
      configured: false,
      refresh: async () => [],
      getMessages: () => [],
      destroy() {},
    };
  }

  setOpenLabel('正在连接…', true);
  renderEmpty('正在收集来自星穹的留言…');
  updateCounter();
  loadMessages({ force: true });
  state.pollTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible' && !state.submitting) loadMessages();
  }, GUESTBOOK_LIMITS.pollMs);

  return {
    configured: true,
    refresh: () => loadMessages({ force: true }),
    open: openModal,
    close: closeModal,
    getMessages: () => [...state.messages],
    destroy() {
      window.clearInterval(state.pollTimer);
      window.clearTimeout(state.closeTimer);
      document.removeEventListener('keydown', handleDocumentKeydown);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
    },
  };
}

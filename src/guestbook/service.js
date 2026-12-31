import { GUESTBOOK_LIMITS } from './filters.js';

const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const SUPABASE_ANON_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
const TABLE_PATH = '/rest/v1/guest_messages';
const MESSAGE_FIELDS = 'id,nickname,content,created_at';
const CLIENT_TOKEN_KEY = 'aurelia.guestbook.clientToken';
const COOLDOWN_KEY = 'aurelia.guestbook.lastSubmit';
const NICKNAME_KEY = 'aurelia.guestbook.nickname';
let memoryClientToken = '';
let memoryCooldown = 0;

export const guestbookConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export class GuestbookError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.name = 'GuestbookError';
    this.code = code;
    this.status = status;
  }
}

function makeHeaders(extra = {}) {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    Accept: 'application/json',
    ...extra,
  };
}

function createUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getClientToken() {
  try {
    const existing = window.localStorage.getItem(CLIENT_TOKEN_KEY);
    if (existing) return existing;
    const created = createUuid();
    window.localStorage.setItem(CLIENT_TOKEN_KEY, created);
    return created;
  } catch (_) {
    if (!memoryClientToken) memoryClientToken = createUuid();
    return memoryClientToken;
  }
}

export function getCooldownRemaining(now = Date.now()) {
  let lastSubmit = 0;
  try {
    lastSubmit = Number(window.localStorage.getItem(COOLDOWN_KEY)) || 0;
  } catch (_) {
    lastSubmit = memoryCooldown;
  }
  return Math.max(0, lastSubmit + GUESTBOOK_LIMITS.cooldownMs - now);
}

export function markSubmitted(now = Date.now()) {
  memoryCooldown = now;
  try {
    window.localStorage.setItem(COOLDOWN_KEY, String(now));
  } catch (_) {
    // Local storage can be unavailable in strict privacy modes; the database rate limit still applies.
  }
}

export function getSavedNickname() {
  try {
    return window.localStorage.getItem(NICKNAME_KEY) ?? '';
  } catch (_) {
    return '';
  }
}

export function saveNickname(nickname) {
  try {
    if (nickname && nickname !== '匿名旅人') window.localStorage.setItem(NICKNAME_KEY, nickname);
  } catch (_) {
    // Optional convenience only.
  }
}

function normalizeMessage(row) {
  return {
    id: String(row.id ?? ''),
    nickname: String(row.nickname ?? '匿名旅人'),
    content: String(row.content ?? ''),
    created_at: String(row.created_at ?? ''),
  };
}

function mapSupabaseError(payload, status) {
  const combined = `${payload?.code ?? ''} ${payload?.message ?? ''} ${payload?.details ?? ''}`.toLowerCase();
  if (status === 429 || combined.includes('rate_limited')) {
    return new GuestbookError('rate_limited', '星语升空得太快了，请稍等片刻再试。', status);
  }
  if (combined.includes('profanity_blocked')) {
    return new GuestbookError('blocked', '这条内容包含脏话或辱骂用语，请修改后再提交。', status);
  }
  if (combined.includes('blocked_content')) {
    return new GuestbookError('blocked', '这条内容包含网址或广告信息，请修改后再提交。', status);
  }
  if (combined.includes('repeated_content')) {
    return new GuestbookError('blocked', '请不要连续重复相同字符。', status);
  }
  if (combined.includes('invalid_message') || status === 400) {
    return new GuestbookError('invalid', '留言格式不正确，请检查昵称与内容。', status);
  }
  if (status === 401 || status === 403) {
    return new GuestbookError('unauthorized', '留言墙权限配置异常，请联系页面管理员。', status);
  }
  return new GuestbookError('service', '留言云端暂时不可用，请稍后再试。', status);
}

async function requestJson(url, options = {}) {
  if (!guestbookConfigured) {
    throw new GuestbookError('not_configured', '留言墙尚未连接云端。');
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(url, {
      ...options,
      headers: makeHeaders(options.headers),
      signal: controller.signal,
      cache: 'no-store',
    });

    const text = await response.text();
    let payload = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch (_) {
        payload = { message: text };
      }
    }

    if (!response.ok) throw mapSupabaseError(payload, response.status);
    return payload;
  } catch (error) {
    if (error instanceof GuestbookError) throw error;
    const aborted = error?.name === 'AbortError';
    throw new GuestbookError('network', aborted ? '连接留言云端超时，请稍后重试。' : '暂时无法连接留言云端，请检查网络后重试。');
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchGuestMessages(limit = GUESTBOOK_LIMITS.messages) {
  if (!guestbookConfigured) return [];
  const safeLimit = Math.max(1, Math.min(GUESTBOOK_LIMITS.messages, Number(limit) || GUESTBOOK_LIMITS.messages));
  const params = new URLSearchParams({
    select: MESSAGE_FIELDS,
    order: 'created_at.desc',
    limit: String(safeLimit),
  });
  const payload = await requestJson(`${SUPABASE_URL}${TABLE_PATH}?${params.toString()}`, { method: 'GET' });
  if (!Array.isArray(payload)) throw new GuestbookError('service', '留言云端返回了无法识别的数据。');
  return payload.map(normalizeMessage);
}

export async function createGuestMessage({ nickname, content }) {
  const params = new URLSearchParams({ select: MESSAGE_FIELDS });
  const payload = await requestJson(`${SUPABASE_URL}${TABLE_PATH}?${params.toString()}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      nickname,
      content,
      client_token: getClientToken(),
    }),
  });
  const row = Array.isArray(payload) ? payload[0] : payload;
  if (!row) throw new GuestbookError('service', '留言已发送，但没有收到云端确认，请刷新页面确认。');
  return normalizeMessage(row);
}


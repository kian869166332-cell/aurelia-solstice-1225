import { containsProfanity } from './profanity.js';

export const GUESTBOOK_LIMITS = Object.freeze({
  nickname: 16,
  content: 80,
  messages: 40,
  cooldownMs: 20_000,
  pollMs: 25_000,
  minFillMs: 1_200,
});

const HARD_BLOCK_PATTERNS = [
  /https?:\/\//i,
  /www\./i,
  /t\.me\//i,
  /[a-z0-9-]+\.(?:com|cn|net|org|top|xyz)(?:[\s/]|$)/i,
  /(加微信|加我微信|加[vV微]|代购|刷单|博彩|赌博|色情|约炮|诈骗|贷款|返利|微商|低价出售)/i,
  /(买.{0,8}找我|找我买)/i,
];

function charLength(value) {
  return Array.from(value).length;
}

function truncateChars(value, max) {
  const chars = Array.from(value);
  return chars.length > max ? chars.slice(0, max).join('') : value;
}

export function cleanNickname(value) {
  const normalized = String(value ?? '')
    .normalize('NFKC')
    .replace(/[<>\u0000-\u001f\u007f-\u009f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return '匿名旅人';
  return truncateChars(normalized, GUESTBOOK_LIMITS.nickname);
}

function normalizeContent(value) {
  return String(value ?? '')
    .replace(/[<>\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanContent(value) {
  return truncateChars(normalizeContent(value), GUESTBOOK_LIMITS.content);
}

export function countChars(value) {
  return charLength(cleanContent(value));
}

export function containsBlockedContent(value) {
  const text = String(value ?? '');
  return HARD_BLOCK_PATTERNS.some((pattern) => pattern.test(text)) || /(.)\1{11,}/u.test(text) || containsProfanity(text);
}

export function validateGuestMessage({ nickname, content }) {
  const normalizedContent = normalizeContent(content);
  const clean = {
    nickname: cleanNickname(nickname),
    content: truncateChars(normalizedContent, GUESTBOOK_LIMITS.content),
  };
  const contentLength = charLength(normalizedContent);

  if (contentLength === 0) {
    return { ok: false, code: 'empty', message: '写下一句星语再提交。', data: clean };
  }
  if (contentLength > GUESTBOOK_LIMITS.content) {
    return { ok: false, code: 'too_long', message: `留言最多 ${GUESTBOOK_LIMITS.content} 个字。`, data: clean };
  }
  if (containsBlockedContent(`${clean.nickname} ${normalizedContent}`)) {
    return { ok: false, code: 'blocked', message: '请勿包含脏话、辱骂、网址、广告或连续重复字符。', data: clean };
  }

  return { ok: true, code: 'ok', message: '', data: clean };
}

export function formatTickerContent(value) {
  return cleanContent(value) || '……';
}




